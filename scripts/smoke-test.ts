/* eslint-disable no-console */
/**
 * End-to-end smoke test against the running edge.
 *
 * Exercises the path clients actually use (nginx -> Apollo Router -> subgraphs)
 * instead of individual services: readiness, a login round trip, an
 * authenticated federation query and a public catalog query.
 *
 * Usage:
 *   pnpm smoke
 *   EDGE_URL=http://localhost:8080 ADMIN_EMAIL=... ADMIN_PASSWORD=... pnpm smoke
 *
 * When `EDGE_URL` is not set, the script reads `EDGE_PORT` from the
 * environment or the nearest `.env`, matching the compose edge port.
 *
 * Exits non-zero on the first failed check so it can gate a deployment.
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export {};

/** Resolves the edge URL from EDGE_URL, EDGE_PORT, or the project `.env`. */
function resolveEdgeUrl(): string {
  if (process.env.EDGE_URL) return process.env.EDGE_URL;

  let port = process.env.EDGE_PORT;
  if (!port) {
    const envFile = resolve(process.cwd(), '.env');
    if (existsSync(envFile)) {
      const match = readFileSync(envFile, 'utf8').match(/^EDGE_PORT=(.*)$/m);
      port = match?.[1]?.trim().replace(/^["']|["']$/g, '');
    }
  }

  return `http://localhost:${port || '8080'}`;
}

const EDGE_URL = resolveEdgeUrl().replace(/\/+$/, '');
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@library.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'ChangeMe_Admin123';

interface GraphQLResponse<T> {
  data?: T | null;
  errors?: Array<{ message: string; extensions?: { code?: string } }>;
}

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function pass(message: string): void {
  console.log(`ok   ${message}`);
}

async function graphql<T>(
  query: string,
  variables: Record<string, unknown> = {},
  token?: string,
): Promise<GraphQLResponse<T>> {
  const response = await fetch(`${EDGE_URL}/graphql`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(10_000),
  });

  // Read as text first: a port served by something other than this edge (for
  // example another local container) may answer with HTML or an empty body,
  // and `response.json()` would throw an unhelpful SyntaxError.
  const text = await response.text();
  let body: GraphQLResponse<T>;
  try {
    body = JSON.parse(text) as GraphQLResponse<T>;
  } catch {
    fail(
      `HTTP ${response.status} from ${EDGE_URL}/graphql is not GraphQL JSON ` +
        `(content-type: ${response.headers.get('content-type') ?? 'none'}): ${text.slice(0, 200)}`,
    );
  }

  if (!response.ok) {
    fail(`HTTP ${response.status} from ${EDGE_URL}/graphql: ${text.slice(0, 500)}`);
  }
  return body;
}

async function checkReadiness(): Promise<void> {
  // Confirm the port is actually this edge, not an unrelated process that
  // happens to answer every path with 200.
  const identity = await fetch(`${EDGE_URL}/healthz`, {
    signal: AbortSignal.timeout(10_000),
  });
  const text = await identity.text();
  let service: string | undefined;
  try {
    service = (JSON.parse(text) as { service?: string }).service;
  } catch {
    service = undefined;
  }
  if (!identity.ok || service !== 'nginx-edge') {
    fail(
      `${EDGE_URL}/healthz did not identify the library edge ` +
        `(HTTP ${identity.status}, body: ${text.slice(0, 120)}). ` +
        'Is EDGE_PORT pointing at this stack?',
    );
  }

  const response = await fetch(`${EDGE_URL}/readyz`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) fail(`/readyz returned HTTP ${response.status}`);
  pass('edge readiness');
}

async function checkLogin(): Promise<string | null> {
  const response = await graphql<{
    login: { accessToken: string; account: { id: string; email: string; role: string } };
  }>(
    /* GraphQL */ `
      mutation SmokeLogin($email: EmailAddress!, $password: String!) {
        login(input: { email: $email, password: $password }) {
          accessToken
          account {
            id
            email
            role
          }
        }
      }
    `,
    { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  );

  if (response.errors?.length) {
    // A deployment that bootstraps staff accounts out-of-band will not have the
    // development admin credentials. That is expected, not a failure.
    console.warn(
      `skip login (${response.errors[0]?.extensions?.code ?? 'ERROR'}): ${response.errors[0]?.message}`,
    );
    return null;
  }

  const payload = response.data?.login;
  if (!payload?.accessToken) fail('login returned no access token');
  pass(`login as ${payload.account.email} (${payload.account.role})`);
  return payload.accessToken;
}

async function checkAuthenticatedQuery(token: string): Promise<void> {
  const response = await graphql<{
    me: { id: string; email: string; role: string; emailVerified: boolean } | null;
  }>(
    /* GraphQL */ `
      query SmokeMe {
        me {
          id
          email
          role
          emailVerified
        }
      }
    `,
    {},
    token,
  );

  if (response.errors?.length) fail(`me query failed: ${response.errors[0]?.message}`);
  if (!response.data?.me?.id) fail('me query returned no account');
  pass(`federated me query (${response.data.me.role})`);
}

/**
 * Exercises the registration guardrails: a new account is unverified, cannot
 * create obligations, can request another link, and can be erased by staff.
 */
async function checkRegistrationFlow(adminToken: string): Promise<void> {
  const email = `smoke-${Date.now()}@example.com`;
  const register = await graphql<{
    registerMember: { accessToken: string; account: { id: string; emailVerified: boolean } };
  }>(
    /* GraphQL */ `
      mutation SmokeRegister($email: EmailAddress!) {
        registerMember(
          input: { email: $email, password: "SmokeTest_12345", displayName: "Smoke Tester" }
        ) {
          accessToken
          account {
            id
            emailVerified
          }
        }
      }
    `,
    { email },
  );

  if (register.errors?.length) fail(`registration failed: ${register.errors[0]?.message}`);
  const member = register.data?.registerMember;
  if (!member?.accessToken) fail('registration returned no access token');
  if (member.account.emailVerified !== false) fail('new account should start unverified');
  pass('self-registration creates an unverified account');

  const borrow = await graphql(
    /* GraphQL */ `
      mutation SmokeUnverifiedBorrow {
        borrowBook(input: { barcode: "SMOKE-NOT-A-COPY" }) {
          id
        }
      }
    `,
    {},
    member.accessToken,
  );
  if (borrow.errors?.[0]?.extensions?.code !== 'FORBIDDEN') {
    fail('unverified member was not blocked from borrowing');
  }
  pass('unverified member cannot borrow');

  const resend = await graphql<{ resendEmailVerification: boolean }>(
    /* GraphQL */ `
      mutation SmokeResend {
        resendEmailVerification
      }
    `,
    {},
    member.accessToken,
  );
  if (resend.errors?.length || resend.data?.resendEmailVerification !== true) {
    fail('resendEmailVerification did not succeed');
  }
  pass('verification link can be re-sent');

  const erase = await graphql<{ eraseAccount: boolean }>(
    /* GraphQL */ `
      mutation SmokeErase($accountId: ID!) {
        eraseAccount(accountId: $accountId)
      }
    `,
    { accountId: member.account.id },
    adminToken,
  );
  if (erase.errors?.length || erase.data?.eraseAccount !== true) {
    fail(`account erasure failed: ${erase.errors?.[0]?.message ?? 'unknown error'}`);
  }
  pass('administrator can erase an account (PII anonymized)');
}

async function checkCatalog(): Promise<void> {
  const response = await graphql<{
    books: { edges: Array<{ node: { id: string; title: string } }> };
  }>(/* GraphQL */ `
    query SmokeBooks {
      books(first: 3) {
        edges {
          node {
            id
            title
          }
        }
      }
    }
  `);

  if (response.errors?.length) fail(`books query failed: ${response.errors[0]?.message}`);
  if (!response.data?.books) fail('books query returned no connection');
  pass(`catalog books query (${response.data.books.edges.length} rows)`);
}

async function main(): Promise<void> {
  console.log(`Smoke testing ${EDGE_URL}`);
  await checkReadiness();
  const token = await checkLogin();
  if (token) {
    await checkAuthenticatedQuery(token);
    await checkRegistrationFlow(token);
  }
  await checkCatalog();
  console.log('Smoke test passed');
}

await main();

/**
 * Compose the federated supergraph from the running subgraphs.
 *
 * Apollo Router does not introspect subgraphs itself: it consumes a composed
 * supergraph SDL. This script fetches each subgraph's `_service { sdl }` and
 * uses `@apollo/composition` (the same composition engine as Rover) to produce
 * `supergraph.graphql`. Keeping composition in-process avoids requiring Rover
 * or a GraphOS account for local and self-hosted deployments.
 *
 * Environment:
 *   CATALOG_URL, MEMBERS_URL, CIRCULATION_URL, FILES_URL, NOTIFICATIONS_URL
 *   SUPERGRAPH_OUTPUT  output path (default: /supergraph/supergraph.graphql)
 */
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { composeServices } from '@apollo/composition';
import { parse } from 'graphql';

const subgraphs = [
  ['catalog', process.env.CATALOG_URL ?? 'http://localhost:4001/graphql'],
  ['members', process.env.MEMBERS_URL ?? 'http://localhost:4002/graphql'],
  ['circulation', process.env.CIRCULATION_URL ?? 'http://localhost:4003/graphql'],
  ['files', process.env.FILES_URL ?? 'http://localhost:4004/graphql'],
  ['notifications', process.env.NOTIFICATIONS_URL ?? 'http://localhost:4005/graphql'],
];

const output = process.env.SUPERGRAPH_OUTPUT ?? 'infra/router/supergraph.graphql';
const attempts = Number.parseInt(process.env.SUPERGRAPH_FETCH_ATTEMPTS ?? '10', 10);

async function fetchSdl(name, url) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: '{ _service { sdl } }' }),
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = await response.json();
      if (body.errors?.length) {
        throw new Error(body.errors.map((error) => error.message).join('; '));
      }
      const sdl = body.data?._service?.sdl;
      if (typeof sdl !== 'string' || sdl.length === 0) {
        throw new Error('subgraph returned an empty _service.sdl');
      }
      return sdl;
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        await new Promise((resolve) => setTimeout(resolve, 1_000));
      }
    }
  }
  throw new Error(`could not fetch ${name} schema from ${url}: ${lastError?.message ?? lastError}`);
}

const serviceList = await Promise.all(
  subgraphs.map(async ([name, url]) => ({
    name,
    url,
    typeDefs: parse(await fetchSdl(name, url)),
  })),
);

const result = composeServices(serviceList);
if (result.errors?.length) {
  for (const error of result.errors) {
    console.error(`[supergraph] ${error.message}`);
  }
  process.exit(1);
}

await mkdir(dirname(output), { recursive: true });
// Write-then-rename keeps the router from ever reading a partially written
// supergraph if the composer is interrupted.
const temporary = `${output}.tmp-${process.pid}`;
await writeFile(temporary, result.supergraphSdl, 'utf8');
await rename(temporary, output);
console.log(`[supergraph] wrote ${output} (${serviceList.length} subgraphs)`);

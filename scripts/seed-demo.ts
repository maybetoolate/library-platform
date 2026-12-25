/* eslint-disable no-console */
/**
 * Seeds a small, realistic demo catalog through the public GraphQL edge.
 *
 * Creates publishers, authors, genres, books and physical copies. Every step
 * is idempotent: existing records are matched by name/slug/ISBN/barcode and
 * reused, so re-running the script only fills in what is missing.
 *
 * Usage:
 *   pnpm seed
 *   EDGE_URL=http://localhost:8080 ADMIN_EMAIL=... ADMIN_PASSWORD=... pnpm seed
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export {};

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
  errors?: Array<{ message: string }>;
}

/** Spreads mutations below the edge's default 20 requests/second limit. */
const MIN_INTERVAL_MS = 60;
let nextRequestAt = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function graphql<T>(
  query: string,
  variables: Record<string, unknown>,
  token?: string,
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    const wait = nextRequestAt - Date.now();
    if (wait > 0) await sleep(wait);
    nextRequestAt = Date.now() + MIN_INTERVAL_MS;

    const response = await fetch(`${EDGE_URL}/graphql`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(15_000),
    });

    const text = await response.text();

    if (response.status === 429 && attempt < 5) {
      const retryAfter = Number(response.headers.get('retry-after') ?? '1');
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000);
      continue;
    }

    let body: GraphQLResponse<T>;
    try {
      body = JSON.parse(text) as GraphQLResponse<T>;
    } catch {
      throw new Error(
        `HTTP ${response.status} from ${EDGE_URL}/graphql is not GraphQL JSON: ${text.slice(0, 200)}`,
      );
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${EDGE_URL}/graphql: ${text.slice(0, 500)}`);
    }
    if (body.errors?.length) {
      throw new Error(body.errors.map((error) => error.message).join('; '));
    }
    if (!body.data) throw new Error('GraphQL response contained no data');
    return body.data;
  }
}

/** Computes the check digit for a 12-digit ISBN base, returning ISBN-13. */
function isbn13(base12: string): string {
  if (!/^\d{12}$/.test(base12)) throw new Error(`Invalid ISBN base: ${base12}`);
  let sum = 0;
  for (let index = 0; index < base12.length; index += 1) {
    sum += Number(base12[index]) * (index % 2 === 0 ? 1 : 3);
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return `${base12}${checkDigit}`;
}

const publishers = [
  { name: 'Addison-Wesley', country: 'US', website: 'https://www.informit.com/imprint' },
  { name: 'Prentice Hall', country: 'US', website: 'https://www.pearson.com' },
  { name: 'Houghton Mifflin Harcourt', country: 'US', website: 'https://www.hmhco.com' },
  { name: 'Penguin Books', country: 'GB', website: 'https://www.penguin.co.uk' },
  { name: 'Harper Perennial', country: 'US', website: 'https://www.harpercollins.com' },
  { name: 'Charles Scribner’s Sons', country: 'US', website: null },
  { name: 'Basic Books', country: 'US', website: 'https://www.basicbooks.com' },
  { name: 'Ace Books', country: 'US', website: 'https://www.penguinrandomhouse.com' },
];

const authors = [
  {
    name: 'Andrew Hunt',
    birthYear: 1964,
    nationality: 'US',
    bio: 'Co-author of The Pragmatic Programmer and a longtime advocate of pragmatic software craftsmanship.',
  },
  {
    name: 'David Thomas',
    birthYear: 1956,
    nationality: 'GB',
    bio: 'Software developer and co-author of The Pragmatic Programmer.',
  },
  {
    name: 'Robert C. Martin',
    birthYear: 1952,
    nationality: 'US',
    bio: 'Software engineer and author known for Clean Code and the SOLID principles.',
  },
  {
    name: 'J.R.R. Tolkien',
    birthYear: 1892,
    nationality: 'GB',
    bio: 'Philologist and author of The Hobbit and The Lord of the Rings.',
  },
  {
    name: 'George Orwell',
    birthYear: 1903,
    nationality: 'GB',
    bio: 'Novelist and essayist, author of Animal Farm and Nineteen Eighty-Four.',
  },
  {
    name: 'Harper Lee',
    birthYear: 1926,
    nationality: 'US',
    bio: 'Author of To Kill a Mockingbird, awarded the Pulitzer Prize in 1961.',
  },
  {
    name: 'F. Scott Fitzgerald',
    birthYear: 1896,
    nationality: 'US',
    bio: 'Novelist of the Jazz Age, best known for The Great Gatsby.',
  },
  {
    name: 'Yuval Noah Harari',
    birthYear: 1976,
    nationality: 'IL',
    bio: 'Historian and author of Sapiens and Homo Deus.',
  },
  {
    name: 'Don Norman',
    birthYear: 1935,
    nationality: 'US',
    bio: 'Cognitive scientist and design theorist, author of The Design of Everyday Things.',
  },
  {
    name: 'Frank Herbert',
    birthYear: 1920,
    nationality: 'US',
    bio: 'Science-fiction author best known for the Dune series.',
  },
  {
    name: 'Ursula K. Le Guin',
    birthYear: 1929,
    nationality: 'US',
    bio: 'Author of the Earthsea and Hainish cycles, including The Left Hand of Darkness.',
  },
];

const genres = [
  { name: 'Fiction', slug: 'fiction', description: 'Literary and general fiction.' },
  {
    name: 'Science Fiction',
    slug: 'science-fiction',
    description: 'Speculative fiction rooted in science and technology.',
  },
  { name: 'Classics', slug: 'classics', description: 'Enduring works of classic literature.' },
  {
    name: 'Technology',
    slug: 'technology',
    description: 'Software engineering, computing and design.',
  },
  { name: 'History', slug: 'history', description: 'Historical nonfiction and world history.' },
  {
    name: 'Psychology',
    slug: 'psychology',
    description: 'Human behaviour, cognition and design.',
  },
];

interface SeedBook {
  base12: string;
  title: string;
  subtitle?: string | null;
  description: string;
  publishedYear: number;
  pageCount: number;
  publisher: string;
  authors: string[];
  genres: string[];
}

const books: SeedBook[] = [
  {
    base12: '978013595705',
    title: 'The Pragmatic Programmer',
    subtitle: 'Your Journey to Mastery',
    description:
      'Timeless advice on software development, from personal responsibility and craftsmanship to architecture and testing.',
    publishedYear: 2019,
    pageCount: 352,
    publisher: 'Addison-Wesley',
    authors: ['Andrew Hunt', 'David Thomas'],
    genres: ['technology'],
  },
  {
    base12: '978013235088',
    title: 'Clean Code',
    subtitle: 'A Handbook of Agile Software Craftsmanship',
    description:
      'Principles, patterns and practices for writing readable, maintainable code, illustrated with refactoring examples.',
    publishedYear: 2008,
    pageCount: 464,
    publisher: 'Prentice Hall',
    authors: ['Robert C. Martin'],
    genres: ['technology'],
  },
  {
    base12: '978054792822',
    title: 'The Hobbit',
    subtitle: 'Or There and Back Again',
    description:
      'Bilbo Baggins is swept into an adventure across Middle-earth with a company of dwarves and the wizard Gandalf.',
    publishedYear: 1937,
    pageCount: 310,
    publisher: 'Houghton Mifflin Harcourt',
    authors: ['J.R.R. Tolkien'],
    genres: ['fiction', 'classics'],
  },
  {
    base12: '978045152493',
    title: 'Nineteen Eighty-Four',
    description:
      'Winston Smith works for the Ministry of Truth in a totalitarian state where surveillance and propaganda shape every life.',
    publishedYear: 1949,
    pageCount: 328,
    publisher: 'Penguin Books',
    authors: ['George Orwell'],
    genres: ['fiction', 'science-fiction', 'classics'],
  },
  {
    base12: '978006112008',
    title: 'To Kill a Mockingbird',
    description:
      'In Depression-era Alabama, Scout Finch watches her father defend a Black man falsely accused of a crime.',
    publishedYear: 1960,
    pageCount: 281,
    publisher: 'Harper Perennial',
    authors: ['Harper Lee'],
    genres: ['fiction', 'classics'],
  },
  {
    base12: '978074327356',
    title: 'The Great Gatsby',
    description:
      'Jay Gatsby pursues the American Dream and his lost love Daisy amid the glitter and disillusionment of the 1920s.',
    publishedYear: 1925,
    pageCount: 180,
    publisher: 'Charles Scribner’s Sons',
    authors: ['F. Scott Fitzgerald'],
    genres: ['fiction', 'classics'],
  },
  {
    base12: '978006231609',
    title: 'Sapiens',
    subtitle: 'A Brief History of Humankind',
    description:
      'A sweeping history of how Homo sapiens came to dominate the planet through language, cooperation and shared myths.',
    publishedYear: 2011,
    pageCount: 443,
    publisher: 'Harper Perennial',
    authors: ['Yuval Noah Harari'],
    genres: ['history'],
  },
  {
    base12: '978046505065',
    title: 'The Design of Everyday Things',
    subtitle: 'Revised and Expanded Edition',
    description:
      'An introduction to human-centred design, affordances and the psychology behind everyday objects.',
    publishedYear: 2013,
    pageCount: 368,
    publisher: 'Basic Books',
    authors: ['Don Norman'],
    genres: ['psychology', 'technology'],
  },
  {
    base12: '978044117271',
    title: 'Dune',
    description:
      'Paul Atreides enters the desert world of Arrakis, where spice, politics and survival intertwine.',
    publishedYear: 1965,
    pageCount: 412,
    publisher: 'Ace Books',
    authors: ['Frank Herbert'],
    genres: ['fiction', 'science-fiction'],
  },
  {
    base12: '978044147812',
    title: 'The Left Hand of Darkness',
    description:
      'An envoy from the Ekumen visits the frozen world of Gethen, whose inhabitants have no fixed gender.',
    publishedYear: 1969,
    pageCount: 304,
    publisher: 'Ace Books',
    authors: ['Ursula K. Le Guin'],
    genres: ['fiction', 'science-fiction'],
  },
];

const conditions = ['NEW', 'GOOD', 'GOOD', 'FAIR'] as const;

async function seed(): Promise<void> {
  console.log(`Seeding ${EDGE_URL}`);

  const login = await graphql<{ login: { accessToken: string } }>(
    /* GraphQL */ `
      mutation SeedLogin($email: EmailAddress!, $password: String!) {
        login(input: { email: $email, password: $password }) {
          accessToken
        }
      }
    `,
    { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  );
  const token = login.login.accessToken;

  const state = await graphql<{
    authors: { edges: Array<{ node: { id: string; name: string } }> };
    publishers: { edges: Array<{ node: { id: string; name: string } }> };
    genres: Array<{ id: string; name: string; slug: string }>;
    books: { edges: Array<{ node: { id: string; title: string; isbn13: string | null } }> };
    copies: { edges: Array<{ node: { id: string; barcode: string } }> };
  }>(
    /* GraphQL */ `
      query SeedState {
        authors(first: 100) {
          edges {
            node {
              id
              name
            }
          }
        }
        publishers(first: 100) {
          edges {
            node {
              id
              name
            }
          }
        }
        genres {
          id
          name
          slug
        }
        books(first: 100) {
          edges {
            node {
              id
              title
              isbn13
            }
          }
        }
        copies(first: 100) {
          edges {
            node {
              id
              barcode
            }
          }
        }
      }
    `,
    {},
    token,
  );

  const publisherIds = new Map(state.publishers.edges.map(({ node }) => [node.name, node.id]));
  const authorIds = new Map(state.authors.edges.map(({ node }) => [node.name, node.id]));
  const genreIds = new Map(state.genres.map((genre) => [genre.slug, genre.id]));
  const bookIds = new Map(
    state.books.edges.flatMap(({ node }) => (node.isbn13 ? [[node.isbn13, node.id]] : [])),
  );
  const copyBarcodes = new Set(state.copies.edges.map(({ node }) => node.barcode));

  let createdPublishers = 0;
  for (const publisher of publishers) {
    if (publisherIds.has(publisher.name)) continue;
    const data = await graphql<{ createPublisher: { id: string } }>(
      /* GraphQL */ `
        mutation SeedPublisher($input: CreatePublisherInput!) {
          createPublisher(input: $input) {
            id
          }
        }
      `,
      { input: publisher },
      token,
    );
    publisherIds.set(publisher.name, data.createPublisher.id);
    createdPublishers += 1;
  }

  let createdAuthors = 0;
  for (const author of authors) {
    if (authorIds.has(author.name)) continue;
    const data = await graphql<{ createAuthor: { id: string } }>(
      /* GraphQL */ `
        mutation SeedAuthor($input: CreateAuthorInput!) {
          createAuthor(input: $input) {
            id
          }
        }
      `,
      { input: author },
      token,
    );
    authorIds.set(author.name, data.createAuthor.id);
    createdAuthors += 1;
  }

  let createdGenres = 0;
  for (const genre of genres) {
    if (genreIds.has(genre.slug)) continue;
    const data = await graphql<{ createGenre: { id: string } }>(
      /* GraphQL */ `
        mutation SeedGenre($input: CreateGenreInput!) {
          createGenre(input: $input) {
            id
          }
        }
      `,
      { input: genre },
      token,
    );
    genreIds.set(genre.slug, data.createGenre.id);
    createdGenres += 1;
  }

  let createdBooks = 0;
  for (const book of books) {
    const isbn = isbn13(book.base12);
    if (bookIds.has(isbn)) continue;

    const input = {
      title: book.title,
      subtitle: book.subtitle ?? null,
      isbn13: isbn,
      description: book.description,
      language: 'en',
      publishedYear: book.publishedYear,
      pageCount: book.pageCount,
      publisherId: publisherIds.get(book.publisher) ?? null,
      authors: book.authors.map((name) => ({
        authorId: authorIds.get(name),
        role: 'AUTHOR',
      })),
      genreIds: book.genres.map((slug) => genreIds.get(slug)),
    };

    const data = await graphql<{ createBook: { id: string } }>(
      /* GraphQL */ `
        mutation SeedBook($input: CreateBookInput!) {
          createBook(input: $input) {
            id
          }
        }
      `,
      { input },
      token,
    );
    bookIds.set(isbn, data.createBook.id);
    createdBooks += 1;
  }

  let createdCopies = 0;
  let copyNumber = 0;
  for (const book of books) {
    const bookId = bookIds.get(isbn13(book.base12));
    if (!bookId) continue;

    for (let copyIndex = 0; copyIndex < 2; copyIndex += 1) {
      copyNumber += 1;
      const barcode = `LIB-${String(copyNumber).padStart(4, '0')}`;
      if (copyBarcodes.has(barcode)) continue;

      await graphql(
        /* GraphQL */ `
          mutation SeedCopy($input: AddCopyInput!) {
            addCopy(input: $input) {
              id
            }
          }
        `,
        {
          input: {
            bookId,
            barcode,
            condition: conditions[copyNumber % conditions.length],
            notes: copyIndex === 0 ? 'Reference copy' : null,
          },
        },
        token,
      );
      copyBarcodes.add(barcode);
      createdCopies += 1;
    }
  }

  console.log(
    `Done: +${createdPublishers} publishers, +${createdAuthors} authors, ` +
      `+${createdGenres} genres, +${createdBooks} books, +${createdCopies} copies`,
  );
  console.log(
    `Catalog now has ${publishers.length} seeded publishers, ${authors.length} authors, ` +
      `${genres.length} genres and ${books.length} books (${books.length * 2} seeded copies).`,
  );
}

seed().catch((error: unknown) => {
  console.error(`Seed failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});

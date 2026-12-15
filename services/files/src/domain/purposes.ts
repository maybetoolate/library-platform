/**
 * File purposes shared by upload policy and persistence.
 *
 * Kept dependency-free so both the domain and the drizzle schema can import it
 * without crossing runtime package boundaries.
 */
export const FILE_PURPOSES = ['book_cover', 'ebook', 'avatar', 'attachment'] as const;

export type FilePurpose = (typeof FILE_PURPOSES)[number];

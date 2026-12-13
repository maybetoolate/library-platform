/**
 * Shapes the circulation subgraph receives from other subgraphs.
 *
 * Federation only guarantees the key fields, so resolvers must not assume the
 * rest of a referenced entity is present.
 */
export interface BookReference {
  __typename?: 'Book';
  id: string;
}

export interface MemberReference {
  __typename?: 'Member';
  id: string;
}

/**
 * Shapes the notifications subgraph receives from other subgraphs.
 *
 * Federation only guarantees the key fields, so resolvers must not assume the
 * rest of a referenced entity is present.
 */
export interface MemberReference {
  id: string;
}

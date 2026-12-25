import { buildASTSchema } from 'graphql';
import { describe, expect, it } from 'vitest';
import { resolvers, typeDefs } from './schema.js';

describe('files subgraph schema', () => {
  it('builds with every referenced type present', () => {
    // `assumeValidSDL` skips federation directive checks; building the type map
    // still rejects references to types that do not exist (e.g. a connection
    // pointing at `File` instead of `FileAsset`).
    const schema = buildASTSchema(typeDefs, { assumeValidSDL: true, assumeValid: true });

    expect(schema.getType('FileAsset')).toBeDefined();
    expect(schema.getType('FileEdge')).toBeDefined();
    expect(schema.getType('FileConnection')).toBeDefined();
    expect(resolvers.Query).toBeDefined();
  });
});

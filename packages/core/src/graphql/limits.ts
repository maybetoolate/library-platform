/**
 * GraphQL operation limits.
 *
 * The router rejects pathological documents by size/recursion, but operation
 * shape (deep nesting, alias amplification, huge root selections) is checked
 * here, inside each subgraph, so a single query cannot fan out into unbounded
 * resolver work. Fragments are followed once and cycle-safe; standard GraphQL
 * validation already rejects cyclic fragments before execution.
 */
import {
  GraphQLError,
  Kind,
  type ASTNode,
  type ASTVisitor,
  type DocumentNode,
  type FragmentDefinitionNode,
  type OperationDefinitionNode,
  type SelectionSetNode,
  type ValidationContext,
} from 'graphql';
import { ErrorCodes } from '../errors.js';

export interface OperationLimits {
  /** Maximum selection-set nesting, counting a root field as depth 1. */
  maxDepth: number;
  /** Maximum number of aliased fields in one operation. */
  maxAliases: number;
  /** Maximum number of root fields in one operation. */
  maxRootFields: number;
}

export const DEFAULT_OPERATION_LIMITS: OperationLimits = {
  maxDepth: 15,
  maxAliases: 100,
  maxRootFields: 20,
};

/** Shape-friendly subset of the base env schema. */
export interface OperationLimitEnv {
  GRAPHQL_MAX_DEPTH: number;
  GRAPHQL_MAX_ALIASES: number;
  GRAPHQL_MAX_ROOT_FIELDS: number;
}

/** Builds the server limits from validated env, so services stay declarative. */
export function operationLimitsFromEnv(env: OperationLimitEnv): OperationLimits {
  return {
    maxDepth: env.GRAPHQL_MAX_DEPTH,
    maxAliases: env.GRAPHQL_MAX_ALIASES,
    maxRootFields: env.GRAPHQL_MAX_ROOT_FIELDS,
  };
}

type FragmentMap = ReadonlyMap<string, FragmentDefinitionNode>;

function fieldDepth(
  selectionSet: SelectionSetNode | undefined,
  fragments: FragmentMap,
  fragmentDepth: Map<string, number>,
  visiting: Set<string>,
): number {
  if (!selectionSet) return 0;

  let depth = 0;
  for (const selection of selectionSet.selections) {
    if (selection.kind === Kind.FIELD) {
      depth = Math.max(
        depth,
        1 + fieldDepth(selection.selectionSet, fragments, fragmentDepth, visiting),
      );
      continue;
    }
    if (selection.kind === Kind.INLINE_FRAGMENT) {
      depth = Math.max(
        depth,
        fieldDepth(selection.selectionSet, fragments, fragmentDepth, visiting),
      );
      continue;
    }

    // Fragment spread.
    const name = selection.name.value;
    if (visiting.has(name)) continue;
    const cached = fragmentDepth.get(name);
    if (cached !== undefined) {
      depth = Math.max(depth, cached);
      continue;
    }
    const fragment = fragments.get(name);
    if (!fragment) continue;

    visiting.add(name);
    const fragmentValue = fieldDepth(fragment.selectionSet, fragments, fragmentDepth, visiting);
    visiting.delete(name);
    fragmentDepth.set(name, fragmentValue);
    depth = Math.max(depth, fragmentValue);
  }
  return depth;
}

function countAliases(
  selectionSet: SelectionSetNode | undefined,
  fragments: FragmentMap,
  seen: Set<string>,
): number {
  if (!selectionSet) return 0;

  let aliases = 0;
  for (const selection of selectionSet.selections) {
    if (selection.kind === Kind.FIELD) {
      if (selection.alias) aliases += 1;
      aliases += countAliases(selection.selectionSet, fragments, seen);
    } else if (selection.kind === Kind.INLINE_FRAGMENT) {
      aliases += countAliases(selection.selectionSet, fragments, seen);
    } else {
      const name = selection.name.value;
      if (seen.has(name)) continue;
      const fragment = fragments.get(name);
      if (!fragment) continue;
      seen.add(name);
      aliases += countAliases(fragment.selectionSet, fragments, seen);
    }
  }
  return aliases;
}

function rootFieldCount(
  selectionSet: SelectionSetNode | undefined,
  fragments: FragmentMap,
  seen: Set<string>,
): number {
  if (!selectionSet) return 0;

  let count = 0;
  for (const selection of selectionSet.selections) {
    if (selection.kind === Kind.FIELD) {
      count += 1;
    } else if (selection.kind === Kind.INLINE_FRAGMENT) {
      count += rootFieldCount(selection.selectionSet, fragments, seen);
    } else {
      const name = selection.name.value;
      if (seen.has(name)) continue;
      const fragment = fragments.get(name);
      if (!fragment) continue;
      seen.add(name);
      count += rootFieldCount(fragment.selectionSet, fragments, seen);
    }
  }
  return count;
}

function fragmentDefinitions(document: DocumentNode): FragmentMap {
  const fragments = new Map<string, FragmentDefinitionNode>();
  for (const definition of document.definitions) {
    if (definition.kind === Kind.FRAGMENT_DEFINITION) {
      fragments.set(definition.name.value, definition);
    }
  }
  return fragments;
}

function report(context: ValidationContext, message: string, node: ASTNode): void {
  context.reportError(
    new GraphQLError(message, {
      nodes: node,
      extensions: { code: ErrorCodes.BAD_USER_INPUT },
    }),
  );
}

/** Builds an Apollo `validationRules` entry that enforces operation shape. */
export function createOperationLimitsRule(limits: OperationLimits = DEFAULT_OPERATION_LIMITS) {
  return (context: ValidationContext): ASTVisitor => {
    const fragments = fragmentDefinitions(context.getDocument());

    return {
      OperationDefinition(node: OperationDefinitionNode) {
        const depth = fieldDepth(node.selectionSet, fragments, new Map(), new Set());
        if (depth > limits.maxDepth) {
          report(context, `Query is too deep (${depth} > ${limits.maxDepth})`, node);
        }

        const aliases = countAliases(node.selectionSet, fragments, new Set());
        if (aliases > limits.maxAliases) {
          report(context, `Query uses too many aliases (${aliases} > ${limits.maxAliases})`, node);
        }

        const roots = rootFieldCount(node.selectionSet, fragments, new Set());
        if (roots > limits.maxRootFields) {
          report(
            context,
            `Query selects too many root fields (${roots} > ${limits.maxRootFields})`,
            node,
          );
        }
      },
    };
  };
}

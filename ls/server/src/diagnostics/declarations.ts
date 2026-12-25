import { produce } from '../util/collections';

export type Declarations = {
  readonly aliases: ReadonlySet<string>;
  readonly globalAliases: ReadonlySet<string>;
  readonly suffixAliases: ReadonlySet<string>;
  readonly autoloads: ReadonlySet<string>;
  readonly builtins: ReadonlySet<string>;
};

export type DeclarationFact = {
  readonly kind: keyof Declarations;
  readonly name: string;
};

export function emptyDeclarations(): Declarations {
  return {
    aliases: new Set(),
    globalAliases: new Set(),
    suffixAliases: new Set(),
    autoloads: new Set(),
    builtins: new Set(),
  };
}

/** ソース順で宣言を集約し、各記号表を一度だけ構築する。 */
export function materializeDeclarations(facts: Iterable<DeclarationFact>): Declarations {
  return produce(emptyDeclarations(), (draft) => {
    for (const fact of facts) {
      draft[fact.kind].add(fact.name);
    }
  });
}

function union(left: ReadonlySet<string>, right: ReadonlySet<string>): ReadonlySet<string> {
  return [...right].every((value) => left.has(value)) ? left : new Set([...left, ...right]);
}

/** 親の宣言とローカル宣言を結合し、変更のない記号表を共有する。 */
export function mergeDeclarations(parent: Declarations, local: Declarations): Declarations {
  return {
    aliases: union(parent.aliases, local.aliases),
    globalAliases: union(parent.globalAliases, local.globalAliases),
    suffixAliases: union(parent.suffixAliases, local.suffixAliases),
    autoloads: union(parent.autoloads, local.autoloads),
    builtins: union(parent.builtins, local.builtins),
  };
}

function sameSet(left: ReadonlySet<string>, right: ReadonlySet<string>): boolean {
  return (
    left === right || (left.size === right.size && [...left].every((value) => right.has(value)))
  );
}

export function sameDeclarations(left: Declarations, right: Declarations): boolean {
  return (
    left === right ||
    (sameSet(left.aliases, right.aliases) &&
      sameSet(left.globalAliases, right.globalAliases) &&
      sameSet(left.suffixAliases, right.suffixAliases) &&
      sameSet(left.autoloads, right.autoloads) &&
      sameSet(left.builtins, right.builtins))
  );
}

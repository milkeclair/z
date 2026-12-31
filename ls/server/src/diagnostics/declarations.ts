const kinds = ['aliases', 'globalAliases', 'suffixAliases', 'autoloads', 'builtins'] as const;

type DeclarationKind = (typeof kinds)[number];

export type Declarations = Readonly<Record<DeclarationKind, ReadonlySet<string>>>;

export type DeclarationFact = {
  readonly kind: keyof Declarations;
  readonly name: string;
};

function declarationSets(): Record<DeclarationKind, Set<string>> {
  return {
    aliases: new Set(),
    globalAliases: new Set(),
    suffixAliases: new Set(),
    autoloads: new Set(),
    builtins: new Set(),
  };
}

/** ソース順で宣言を集約し、各記号表を一度だけ構築する。 */
function materializeDeclarations(facts: Iterable<DeclarationFact>): Declarations {
  const declarations = declarationSets();

  for (const fact of facts) {
    declarations[fact.kind].add(fact.name);
  }

  return declarations;
}

/** 複数のソースが持つ記号表を出現順に集約する。ソース側の記号表は変更しない。 */
function combineDeclarations(sources: Iterable<Declarations>): Declarations {
  const declarations = declarationSets();

  for (const source of sources) {
    for (const kind of kinds) {
      for (const name of source[kind]) {
        declarations[kind].add(name);
      }
    }
  }

  return declarations;
}

function union(left: ReadonlySet<string>, right: ReadonlySet<string>): ReadonlySet<string> {
  if (right.values().every((value) => left.has(value))) {
    return left;
  }

  const combined = new Set(left);

  for (const value of right) {
    combined.add(value);
  }

  return combined;
}

/** 親の宣言とローカル宣言を結合し、変更のない記号表を共有する。 */
function mergeDeclarations(parent: Declarations, local: Declarations): Declarations {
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
    left === right || (left.size === right.size && left.values().every((value) => right.has(value)))
  );
}

function sameDeclarations(left: Declarations, right: Declarations): boolean {
  return left === right || kinds.every((kind) => sameSet(left[kind], right[kind]));
}

type DeclarationInput =
  { readonly facts: Iterable<DeclarationFact> } | { readonly sources: Iterable<Declarations> };

/** ファイルとプロジェクトの記号表を同じ規則で比較し、内側のスコープでは親の未変更の集合を共有する。 */
export function collectDeclarations(input: DeclarationInput = { facts: [] }) {
  const symbols =
    'facts' in input ? materializeDeclarations(input.facts) : combineDeclarations(input.sources);

  return {
    symbols,
    matches: (other: Declarations) => sameDeclarations(symbols, other),
    extend: (parent: Declarations) => mergeDeclarations(parent, symbols),
  };
}

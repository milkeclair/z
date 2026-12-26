/** 各種宣言の空の記号表を、集約処理とは独立したテスト入力として用意する。 */
export function declarationFixture() {
  return {
    aliases: new Set<string>(),
    globalAliases: new Set<string>(),
    suffixAliases: new Set<string>(),
    autoloads: new Set<string>(),
    builtins: new Set<string>(),
  };
}

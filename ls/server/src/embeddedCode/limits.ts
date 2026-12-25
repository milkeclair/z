// 文字数予算はJavaScript文字列のUTF-16コード単位で数える。
const DEFAULT_TEXT_BUDGET = 1_048_576;

/** 埋め込みコードの復号と探索で共有する既定の上限。 */
export const DEFAULT_CODE_LIMITS = {
  depth: 32,
  text: DEFAULT_TEXT_BUDGET,
};

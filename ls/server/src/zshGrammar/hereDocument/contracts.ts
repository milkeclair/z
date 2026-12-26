/** 終端行の識別と本文に適用する引用・タブの規則。 */
export type HereDocDelimiter = {
  readonly delimiter: string;
  readonly quoted: boolean;
  readonly stripTabs: boolean;
};

/** 対応する開始演算子を持つ本文の読み取り要求。 */
export type HereDocRequest = HereDocDelimiter & {
  readonly operatorOffset: number;
};

/** 本文と終端のトークンが共有する読み取り結果。 */
export type HereDocMetadata = HereDocRequest & {
  readonly closed: boolean;
};

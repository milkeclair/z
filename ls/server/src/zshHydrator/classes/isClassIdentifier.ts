import { readVariableName } from '../../zshGrammar/variableName';

/** 実行時に予約した名前を、静的なクラスの識別子から除外する。 */
export function isClassIdentifier(value: string | null | undefined): value is string {
  return (
    typeof value === 'string' &&
    readVariableName(value) === value.length &&
    !value.startsWith('z_cls_')
  );
}

import { decodeLiteral } from '../../embeddedSource/literal';
import { namedKey } from '../../shellSemantics/namedKey';
import type { SimpleCommandNode, WordNode } from '../../zshParser/ast';
import type { SourceRange } from '../../zshParser/source/location';
import { rangeWithinText } from '../../zshParser/source/rangeWithinText';

/** 属性名と必須のdefault引数を、元の単語の参照を保って読み取る。 */
function attributeArguments(command: SimpleCommandNode): {
  readonly nameNode: WordNode;
  readonly defaultValue: WordNode;
} | null {
  if (command.syntax.arguments.length !== 2) {
    return null;
  }

  const index = command.syntax.arguments.findIndex((word) => namedKey(word) === 'default');

  if (index < 0) {
    return null;
  }

  const nameNode = command.syntax.arguments[1 - index];

  return namedKey(nameNode) === 'default'
    ? null
    : { nameNode, defaultValue: command.syntax.arguments[index] };
}

/** 引用と展開の構文を保ちながら、default=を除いた値の物理位置を返す。 */
function attributeValueRange(word: WordNode): SourceRange {
  const ranges = word.parts.flatMap((part, index): readonly SourceRange[] => {
    if (part.kind !== 'stringLiteral') {
      return [part.range];
    }

    const segment: WordNode = { ...word, range: part.range, raw: part.value, parts: [part] };
    const decoded = decodeLiteral(segment, 'editing');

    if (!decoded) {
      return [];
    }

    const spans = decoded.spans.slice(index === 0 ? 'default='.length : 0);

    if (spans.length === 0) {
      return [];
    }

    return [
      rangeWithinText(
        { text: segment.raw, range: segment.range },
        { start: spans[0].start, end: spans[spans.length - 1].end },
      ),
    ];
  });

  return ranges.length
    ? { start: ranges[0].start, end: ranges[ranges.length - 1].end }
    : { start: word.range.end, end: word.range.end };
}

export const Attribute = { arguments: attributeArguments, valueRange: attributeValueRange };

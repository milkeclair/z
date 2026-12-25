import { again, done, loop } from '../util/loop';
import { type DelimiterKind, delimitedEnd } from './delimiters';

const Open = '((';
const Close = '))';
const RequiredSeparators = 2;

type NestedRegion = {
  readonly start: number;
  readonly kind: DelimiterKind;
};

const NestedKinds: ReadonlyMap<string, DelimiterKind> = new Map([
  ['(', 'patternParen'],
  ["'", 'single'],
  ['"', 'double'],
  ['`', 'backtick'],
]);

function nestedRegion(text: string, offset: number): NestedRegion | null {
  const char = text[offset];

  if (char === '$') {
    if (text[offset + 1] === '{') {
      return { start: offset + 1, kind: 'brace' };
    }

    if (text[offset + 1] === '(') {
      return { start: offset + 1, kind: text[offset + 2] === '(' ? 'arithmetic' : 'paren' };
    }
  }

  const kind = NestedKinds.get(char);

  return kind ? { start: offset, kind } : null;
}

/** 算術forの3つの節を区切るセミコロンだけを確認する。引用や入れ子内の記号は数えない。 */
export function hasThreeClauses(raw: string): boolean {
  if (!raw.startsWith(Open) || !raw.endsWith(Close)) {
    return false;
  }

  const text = raw.slice(Open.length, -Close.length);
  const initial = { offset: 0, separators: 0 };

  return loop<typeof initial, boolean>(initial, (progress) => {
    const { offset, separators } = progress;

    if (offset >= text.length) {
      return done(separators === RequiredSeparators);
    }

    if (separators > RequiredSeparators) {
      return done(false);
    }

    if (text[offset] === '\\') {
      return again({ offset: offset + 2, separators });
    }

    const region = nestedRegion(text, offset);

    if (region) {
      return again({
        offset: delimitedEnd({ text, start: region.start, kind: region.kind }) ?? text.length,
        separators,
      });
    }

    return again({ offset: offset + 1, separators: separators + (text[offset] === ';' ? 1 : 0) });
  });
}

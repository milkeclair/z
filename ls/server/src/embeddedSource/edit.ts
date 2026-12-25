import { again, done, loop } from '../util/loop';
import { type StaticQuote, staticQuoteBoundary } from '../zshGrammar/quote/staticQuoteBoundary';
import type { SourceRange } from '../zshParser/source/location';
import type { EmbeddedSource } from './embedding';
import { codeRange } from './sourceMap';

/** 編集位置までの引用状態を読み、外側の文字列へ挿入するときのescape方法を決める。 */
function quoteAt(raw: string, end: number): StaticQuote {
  return loop<
    {
      readonly index: number;
      readonly quote: StaticQuote;
    },
    StaticQuote
  >({ index: 0, quote: '' }, (quoteProgress) => {
    const { index, quote } = quoteProgress;

    if (index >= end) {
      return done(quote);
    }

    const char = raw[index];

    if (char === '\\' && quote !== "'") {
      return again({ index: index + 2, quote });
    }

    const boundary = staticQuoteBoundary({ raw, index, quote });

    return again(
      boundary
        ? { index: index + boundary.width, quote: boundary.quote }
        : { index: index + 1, quote },
    );
  });
}

function singleQuoted(text: string): string {
  return `'${text.replaceAll("'", "'\\''")}'`;
}

/** シェルへ評価させる文字を増やさず、元の引用方式に合わせて挿入する。 */
function escaped(text: string, quote: StaticQuote): string {
  if (quote === "'") {
    return text.replaceAll("'", "'\\''");
  }

  if (quote === '"') {
    return [...text]
      .map((char) => ('\\$"'.includes(char) || char === '`' ? `\\${char}` : char))
      .join('');
  }

  if (quote === 'ansi') {
    return text
      .replaceAll('\\', '\\\\')
      .replaceAll("'", "\\'")
      .replaceAll('\n', '\\n')
      .replaceAll('\r', '\\r')
      .replaceAll('\t', '\\t');
  }

  return singleQuoted(text);
}

type EditPlan = {
  readonly range: SourceRange;
  readonly insert: (text: string) => string;
};

/** 一段の引用について、編集範囲と挿入文字列の変換を別々に確定する。 */
function layerEdit(current: EmbeddedSource, range: SourceRange): EditPlan {
  const mapped = codeRange(current.positions.local, range);
  const start = mapped.start.offset - current.word.range.start.offset;
  const end = mapped.end.offset - current.word.range.start.offset;
  const before = quoteAt(current.word.raw, start);
  const after = quoteAt(current.word.raw, end);

  if (before === after) {
    return { range: mapped, insert: (text) => escaped(text, before) };
  }

  const prefix = current.decoded.prefix + current.decoded.literal.text.slice(0, range.start.offset);
  const suffix = current.decoded.literal.text.slice(range.end.offset);
  const isUnterminated = current.decoded.literal.unterminated === true;

  return {
    range: current.word.range,
    insert: (text) => {
      const replacement = singleQuoted(prefix + text + suffix);

      return isUnterminated ? replacement.slice(0, -1) : replacement;
    },
  };
}

/** 同じ補完位置に対する候補ごとの座標・引用状態の再計算を避ける。 */
export function codeEditPlan(embedding: EmbeddedSource, range: SourceRange): EditPlan {
  type Layer = {
    readonly current: EmbeddedSource | undefined;
    readonly range: SourceRange;
  };
  const transforms: ((text: string) => string)[] = [];
  const outerRange = loop<Layer, SourceRange>(
    { current: embedding, range },
    ({ current, range }) => {
      if (!current) {
        return done(range);
      }

      const edit = layerEdit(current, range);
      transforms.push(edit.insert);

      return again({ current: current.parent, range: edit.range });
    },
  );

  return {
    range: outerRange,
    insert: (text) => transforms.reduce((value, transform) => transform(value), text),
  };
}

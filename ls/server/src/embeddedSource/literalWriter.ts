import type { DecodedLiteral, SourceSpan } from './literalTypes';

type EncodedByte = SourceSpan & { readonly value: number };

export type LiteralWriter = {
  readonly append: (segment: { readonly text: string; readonly source: SourceSpan }) => void;
  readonly appendByte: (encoded: EncodedByte) => void;
  readonly flushBytes: () => boolean;
  readonly markEnd: (end: number) => void;
  readonly finish: (isUnterminated: boolean) => DecodedLiteral | null;
};

/** 一回の復号に閉じた出力。文字列と元のUTF-16範囲を同じ操作で追加する。 */
export function literalWriter(): LiteralWriter {
  const output: {
    chunks: string[];
    spans: SourceSpan[];
    bytes: EncodedByte[];
    end: number;
  } = { chunks: [], spans: [], bytes: [], end: 0 };
  const { chunks, spans, bytes } = output;

  function append({ text, source }: { readonly text: string; readonly source: SourceSpan }): void {
    chunks.push(text);

    if (text.length === 1) {
      spans.push({ ...source });
    } else {
      for (const unit of text) {
        // 非BMP文字は二つのUTF-16コード単位を持つ。
        if (unit.length === 2) {
          spans.push({ ...source });
        }

        spans.push({ ...source });
      }
    }

    output.end = source.end;
  }

  function appendByte(encoded: EncodedByte): void {
    bytes.push(encoded);
  }

  function flushBytes(): boolean {
    if (!bytes.length) {
      return true;
    }

    try {
      const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
        Uint8Array.from(bytes.map((encoded) => encoded.value)),
      );
      Iterator.from(text).reduce((byteOffset, char) => {
        const width = Buffer.byteLength(char, 'utf8');
        const first = bytes[byteOffset];
        const last = bytes[byteOffset + width - 1];
        append({ text: char, source: { start: first.start, end: last.end } });

        return byteOffset + width;
      }, 0);

      bytes.length = 0;

      return true;
    } catch {
      return false;
    }
  }

  function markEnd(end: number): void {
    output.end = end;
  }

  function finish(isUnterminated: boolean): DecodedLiteral | null {
    if (!flushBytes()) {
      return null;
    }

    const text = chunks.join('');

    if (text.includes('\0') || !text.isWellFormed()) {
      return null;
    }

    return {
      text,
      spans: [...spans],
      end: output.end,
      ...(isUnterminated ? { unterminated: true } : {}),
    };
  }

  return { append, appendByte, flushBytes, markEnd, finish };
}

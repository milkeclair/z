import { again, done, loop } from '../../util/loop';
import { numberRange } from '../../util/numberRange';

type Escape = {
  readonly value: string;
  readonly end: number;
  readonly byte: boolean;
  readonly valid: boolean;
};

type EscapePrefix = {
  readonly index: number;
  readonly mask: number;
  readonly control: boolean;
  readonly escapedCharacter: boolean;
};

const NAMED_ESCAPES: Readonly<Record<string, string>> = {
  a: '\x07',
  b: '\b',
  e: '\x1b',
  E: '\x1b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\x0b',
};

type NumericEscape = {
  readonly radix: number;
  readonly digits: string;
  readonly maxDigits: number;
  readonly prefixLength: number;
  readonly byte: boolean;
};

const HexDigits = '0123456789abcdef';
const Octal: NumericEscape = {
  radix: 8,
  digits: '01234567',
  maxDigits: 3,
  prefixLength: 0,
  byte: true,
};
const HexEscapes: ReadonlyMap<string, NumericEscape> = new Map([
  ['x', { radix: 16, digits: HexDigits, maxDigits: 2, prefixLength: 1, byte: true }],
  ['u', { radix: 16, digits: HexDigits, maxDigits: 4, prefixLength: 1, byte: false }],
  ['U', { radix: 16, digits: HexDigits, maxDigits: 8, prefixLength: 1, byte: false }],
]);

const MetaMask = 0x80;
const ByteMask = 0xff;
const ControlMask = 0x1f;
const DeleteCode = 0x7f;

const MaximumCodePoint = 0x10ffff;
const SurrogateStart = 0xd800;
const SurrogateEnd = 0xdfff;

function numericForm(char: string): NumericEscape | undefined {
  return char >= '0' && char <= '7' ? Octal : HexEscapes.get(char);
}

function isUnicodeScalar(code: number): boolean {
  return code <= MaximumCodePoint && (code < SurrogateStart || code > SurrogateEnd);
}

function escapePrefix(raw: string, start: number): EscapePrefix {
  return loop<EscapePrefix, EscapePrefix>(
    { index: start + 1, mask: 0, control: false, escapedCharacter: true },
    (parsedPrefix) => {
      const kind = raw[parsedPrefix.index];

      if ((kind !== 'M' && kind !== 'C') || raw[parsedPrefix.index + 1] !== '-') {
        return done(parsedPrefix);
      }

      const next = parsedPrefix.index + 2;
      const escapedCharacter = raw[next] === '\\';

      return again({
        index: next + (escapedCharacter ? 1 : 0),
        mask: kind === 'M' ? MetaMask : parsedPrefix.mask,
        control: parsedPrefix.control || kind === 'C',
        escapedCharacter,
      });
    },
  );
}

function escapeValue(raw: string, prefix: EscapePrefix): Escape {
  const { index, escapedCharacter } = prefix;
  const char = raw[index] ?? '';
  const form = escapedCharacter ? numericForm(char) : undefined;

  if (form) {
    const first = index + form.prefixLength;
    const boundary = Math.min(raw.length, first + form.maxDigits);
    const end =
      numberRange({ start: first, end: boundary }).find(
        (cursor) => !form.digits.includes(raw[cursor].toLowerCase()),
      ) ?? boundary;

    if (end > first) {
      const code = Number.parseInt(raw.slice(first, end), form.radix);

      return {
        end,
        byte: form.byte,
        valid: form.byte || isUnicodeScalar(code),
        value: String.fromCodePoint(form.byte ? code & ByteMask : Math.min(code, MaximumCodePoint)),
      };
    }

    return { value: '\0', byte: true, valid: true, end: index + 1 };
  }

  return {
    value: escapedCharacter ? (NAMED_ESCAPES[char] ?? char) : char,
    end: index + 1,
    byte: false,
    valid: true,
  };
}

function controlCode(code: number): number {
  return code === '?'.charCodeAt(0) ? DeleteCode : code & ControlMask;
}

/** シェル展開を評価せず、ANSI引用内のエスケープを1つ復号する。 */
export function ansiEscape(raw: string, start: number): Escape {
  const prefix = escapePrefix(raw, start);
  const decoded = escapeValue(raw, prefix);

  if (!prefix.mask && !prefix.control) {
    return decoded;
  }

  const code = decoded.value.charCodeAt(0);
  const adjusted = prefix.control ? controlCode(code) : code;

  return {
    ...decoded,
    value: String.fromCharCode(adjusted | prefix.mask),
    byte: true,
  };
}

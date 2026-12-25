import { again, done, loop } from '../../../../util/loop';
import { delimitedEnd } from '../../../../zshGrammar/delimiters';
import type { ProcessSubstitutionNode, VariableReferenceNode } from '../../../ast';
import { rangeWithinText } from '../../../source/rangeWithinText';
import { createExpansionNode, type ExpansionNodeKind } from '../expansionNode';
import { createVariableNameNode, isNameStart, readNameEnd } from '../variableName';
import type { ActiveQuote, ExpansionReadResult, WordContext, WordSource } from './types';

type ExpansionInput = {
  readonly source: WordSource;
  readonly context: WordContext;
  readonly processStarts?: ReadonlySet<number>;
  readonly index: number;
  readonly quote: ActiveQuote;
};

type DelimitedSyntax = {
  readonly kind: ExpansionNodeKind | 'processSubstitution';
  readonly delimiter: 'backtick' | 'paren' | 'brace' | 'arithmetic';
  readonly delimiterStart: number;
};

type ExpansionPrefix = {
  readonly text: string;
  readonly index: number;
  readonly quote: ActiveQuote;
  readonly processStarts?: ReadonlySet<number>;
};

const SpecialParameterChars = new Set(['@', '*', '?', '!', '$', '-']);

/** 展開の開始部だけを判断し、終端の探索やAST生成とは分離する。 */
function delimitedSyntax(prefix: ExpansionPrefix): DelimitedSyntax | null {
  const { text, index } = prefix;
  const char = text[index];
  const next = text[index + 1];

  if (char === '`') {
    return { kind: 'commandSubstitution', delimiter: 'backtick', delimiterStart: index };
  } else if (isProcessPrefix(prefix)) {
    return { kind: 'processSubstitution', delimiter: 'paren', delimiterStart: index + 1 };
  } else if (char !== '$') {
    return null;
  } else if (next === '{') {
    return { kind: 'parameterExpansion', delimiter: 'brace', delimiterStart: index + 1 };
  } else if (next === '(' && text[index + 2] === '(') {
    return { kind: 'arithmeticExpansion', delimiter: 'arithmetic', delimiterStart: index + 1 };
  } else if (next === '(') {
    return { kind: 'commandSubstitution', delimiter: 'paren', delimiterStart: index + 1 };
  } else {
    return null;
  }
}

function isProcessPrefix({ text, index, quote, processStarts }: ExpansionPrefix): boolean {
  return (
    quote === 'none' &&
    ['<', '>', '='].includes(text[index]) &&
    text[index + 1] === '(' &&
    (text[index] !== '=' ||
      index === 0 ||
      text[index - 1] === '=' ||
      Boolean(processStarts?.has(index)))
  );
}

export function readExpansion({
  source,
  context,
  processStarts,
  index,
  quote,
}: ExpansionInput): ExpansionReadResult | null {
  const syntax = delimitedSyntax({ text: source.text, index, quote, processStarts });

  if (syntax) {
    return readDelimited({ source, context, index, syntax });
  } else if (source.text[index] === '$') {
    return readSpecialParameter(source, index) ?? readVariableReference(source, index);
  } else {
    return null;
  }
}

function readDelimited({
  source,
  context,
  index,
  syntax,
}: {
  readonly source: WordSource;
  readonly context: WordContext;
  readonly index: number;
  readonly syntax: DelimitedSyntax;
}): ExpansionReadResult {
  const end =
    delimitedEnd(source.text, syntax.delimiterStart, syntax.delimiter) ?? source.text.length;
  const raw = source.text.slice(index, end);
  const range = rangeWithinText(source.range, source.text, index, end);

  if (syntax.kind === 'processSubstitution') {
    return {
      node: {
        kind: syntax.kind,
        raw,
        range,
        direction: processDirection(raw),
        body: context.readBody?.(raw, range) ?? null,
      },
      nextIndex: end,
    };
  } else {
    return {
      node: createExpansionNode({ kind: syntax.kind, raw, range, readBody: context.readBody }),
      nextIndex: end,
    };
  }
}

function processDirection(raw: string): ProcessSubstitutionNode['direction'] {
  switch (raw[0]) {
    case '<':
      return 'input';
    case '>':
      return 'output';
    default:
      return 'file';
  }
}

function readVariableReference(source: WordSource, index: number): ExpansionReadResult | null {
  const { text, range } = source;
  const nameStart = index + 1;

  if (!isNameStart(text[nameStart] ?? '')) {
    return null;
  } else {
    const nameEnd = readNameEnd({ value: text, index: nameStart + 1, max: text.length });
    const name = createVariableNameNode({
      value: text.slice(nameStart, nameEnd),
      range: rangeWithinText(range, text, nameStart, nameEnd),
    });

    return {
      node: {
        kind: 'variableReference',
        range: rangeWithinText(range, text, index, nameEnd),
        sigil: '$',
        name,
      } satisfies VariableReferenceNode,
      nextIndex: nameEnd,
    };
  }
}

function readSpecialParameter(source: WordSource, index: number): ExpansionReadResult | null {
  const { text, range } = source;
  const end = specialParameterEnd(text, index + 1);

  if (end === null) {
    return null;
  } else {
    return {
      node: createExpansionNode({
        kind: 'parameterExpansion',
        range: rangeWithinText(range, text, index, end),
        raw: text.slice(index, end),
      }),
      nextIndex: end,
    };
  }
}

function specialParameterEnd(text: string, start: number): number | null {
  const char = text[start] ?? '';

  if (start >= text.length) {
    return null;
  } else if (isAsciiDigit(char)) {
    return readDigitsEnd(text, start + 1);
  } else if (char === '#') {
    return hashParameterEnd(text, start);
  } else if (SpecialParameterChars.has(char)) {
    return start + 1;
  } else {
    return null;
  }
}

function hashParameterEnd(text: string, start: number): number {
  const afterHash = start + 1;
  const next = text[afterHash] ?? '';

  if (isNameStart(next)) {
    return readNameEnd({ value: text, index: afterHash + 1, max: text.length });
  } else if (isAsciiDigit(next)) {
    return readDigitsEnd(text, afterHash + 1);
  } else {
    return afterHash;
  }
}

function readDigitsEnd(text: string, index: number): number {
  return loop(index, (cursor) =>
    cursor < text.length && isAsciiDigit(text[cursor] ?? '') ? again(cursor + 1) : done(cursor),
  );
}

function isAsciiDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

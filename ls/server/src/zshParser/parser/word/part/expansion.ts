import { readDecimal } from '../../../../zshGrammar/decimal';
import { delimitedEnd } from '../../../../zshGrammar/delimiters';
import { readVariableName } from '../../../../zshGrammar/variableName';
import type { ProcessSubstitutionNode, VariableReferenceNode } from '../../../ast';
import { createExpansionNode, type ExpansionNodeKind } from '../expansionNode';
import { createVariableNameNode } from '../variableName';
import type { ActiveQuote, ExpansionReadResult, IndexedWordSource } from './types';

type ExpansionInput = {
  readonly source: IndexedWordSource;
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
  processStarts,
  index,
  quote,
}: ExpansionInput): ExpansionReadResult | null {
  const syntax = delimitedSyntax({ text: source.text, index, quote, processStarts });

  if (syntax) {
    return readDelimited({ source, index, syntax });
  } else if (source.text[index] === '$') {
    return readSpecialParameter(source, index) ?? readVariableReference(source, index);
  } else {
    return null;
  }
}

function readDelimited({
  source,
  index,
  syntax,
}: {
  readonly source: IndexedWordSource;
  readonly index: number;
  readonly syntax: DelimitedSyntax;
}): ExpansionReadResult {
  const end =
    delimitedEnd({ text: source.text, start: syntax.delimiterStart, kind: syntax.delimiter }) ??
    source.text.length;
  const raw = source.text.slice(index, end);
  const range = source.rangeAt(index, end);

  if (syntax.kind === 'processSubstitution') {
    return {
      node: {
        kind: syntax.kind,
        raw,
        range,
        direction: processDirection(raw),
        body: null,
      },
      nextIndex: end,
    };
  } else {
    return {
      node: createExpansionNode({ kind: syntax.kind, raw, range }),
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

function readVariableReference(
  source: IndexedWordSource,
  index: number,
): ExpansionReadResult | null {
  const { text, rangeAt } = source;
  const nameStart = index + 1;

  const nameEnd = readVariableName(text, nameStart);

  if (nameEnd === null) {
    return null;
  } else {
    const name = createVariableNameNode({
      value: text.slice(nameStart, nameEnd),
      range: rangeAt(nameStart, nameEnd),
    });

    return {
      node: {
        kind: 'variableReference',
        range: rangeAt(index, nameEnd),
        sigil: '$',
        name,
      } satisfies VariableReferenceNode,
      nextIndex: nameEnd,
    };
  }
}

function readSpecialParameter(
  source: IndexedWordSource,
  index: number,
): ExpansionReadResult | null {
  const { text, rangeAt } = source;
  const end = specialParameterEnd(text, index + 1);

  if (end === null) {
    return null;
  } else {
    return {
      node: createExpansionNode({
        kind: 'parameterExpansion',
        range: rangeAt(index, end),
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
  } else if (char === '#') {
    return hashParameterEnd(text, start);
  } else if (SpecialParameterChars.has(char)) {
    return start + 1;
  } else {
    return readDecimal(text, start);
  }
}

function hashParameterEnd(text: string, start: number): number {
  const afterHash = start + 1;

  return readVariableName(text, afterHash) ?? readDecimal(text, afterHash) ?? afterHash;
}

import { skipLineContinuations } from '../../../../zshGrammar/continuation/lineContinuations';
import { readDecimal } from '../../../../zshGrammar/decimal';
import { delimitedEnd } from '../../../../zshGrammar/delimiters';
import { readVariableName } from '../../../../zshGrammar/variableName';
import type {
  ProcessSubstitutionNode,
  VariableNameNode,
  VariableReferenceNode,
} from '../../../ast';
import { type DelimitedSyntax, readDelimitedSyntax } from './delimitedSyntax';
import { createExpansionNode } from './expansionNode';
import type { ActiveQuote, ExpansionReadResult, IndexedWordSource } from './types';

type ExpansionInput = {
  readonly source: IndexedWordSource;
  readonly processStarts?: ReadonlySet<number>;
  readonly index: number;
  readonly quote: ActiveQuote;
};

const SpecialParameterChars = new Set(['@', '*', '?', '!', '$', '-']);

export function readExpansion({
  source,
  processStarts,
  index,
  quote,
}: ExpansionInput): ExpansionReadResult | null {
  const syntax = readDelimitedSyntax({ text: source.text, index, quote, processStarts });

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
  const nameStart = skipLineContinuations(text, index + 1);

  const nameEnd = readVariableName(text, { start: nameStart, skipContinuations: true });

  if (nameEnd === null) {
    return null;
  } else {
    const name: VariableNameNode = {
      kind: 'variableName',
      value: text.slice(nameStart, nameEnd).replaceAll('\\\n', ''),
      range: rangeAt(nameStart, nameEnd),
    };

    return {
      node: {
        kind: 'variableReference',
        range: rangeAt(index, nameEnd),
        raw: text.slice(index, nameEnd),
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
  const end = specialParameterEnd(text, skipLineContinuations(text, index + 1));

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
    return readDecimal(text, { start, skipContinuations: true });
  }
}

function hashParameterEnd(text: string, start: number): number {
  const afterHash = skipLineContinuations(text, start + 1);
  const options = { start: afterHash, skipContinuations: true };

  return readVariableName(text, options) ?? readDecimal(text, options) ?? start + 1;
}

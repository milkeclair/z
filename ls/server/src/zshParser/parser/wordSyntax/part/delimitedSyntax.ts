import { arithmeticOpeningEnd } from '../../../../zshGrammar/continuation/arithmeticOpeningEnd';
import { skipLineContinuations } from '../../../../zshGrammar/continuation/lineContinuations';
import type { ExpansionNodeKind } from './expansionNode';
import type { ActiveQuote } from './types';

export type DelimitedSyntax = {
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

/** 展開の開始部だけを判断し、終端の探索やAST生成とは分離する。 */
export function readDelimitedSyntax(prefix: ExpansionPrefix): DelimitedSyntax | null {
  const { text, index } = prefix;
  const char = text[index];

  if (char === '`') {
    return { kind: 'commandSubstitution', delimiter: 'backtick', delimiterStart: index };
  } else if (isProcessPrefix(prefix)) {
    return { kind: 'processSubstitution', delimiter: 'paren', delimiterStart: index + 1 };
  } else if (char !== '$') {
    return null;
  }

  const delimiterStart =
    prefix.quote === 'double' ? index + 1 : skipLineContinuations(text, index + 1);
  const next = text[delimiterStart];

  if (next === '{') {
    return { kind: 'parameterExpansion', delimiter: 'brace', delimiterStart };
  } else if (next === '(' && arithmeticOpeningEnd(text, delimiterStart) !== null) {
    return { kind: 'arithmeticExpansion', delimiter: 'arithmetic', delimiterStart };
  } else if (next === '(') {
    return { kind: 'commandSubstitution', delimiter: 'paren', delimiterStart };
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

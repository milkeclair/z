import { appendItems, collectArray } from '../../../../util/collections';
import { again, done, loop } from '../../../../util/loop';
import type { FunctionHeader, FunctionParentheses, OptionNode, WordNode } from '../../../ast';
import type { Token } from '../../../lexer';
import { isOperator } from '../../../lexer/token';
import { createOptionNodeFromToken } from '../../option';
import type { ParseState } from '../../state';
import { addDiagnostic, advanceState, currentToken, skipTrivia } from '../../state';
import { createWordNode } from '../../word';
import { isFunctionKeyword } from './detect';

type HeaderResult = {
  readonly header: FunctionHeader;
  readonly state: ParseState;
};

type ParenthesesResult = {
  readonly parentheses: FunctionParentheses | null;
  readonly state: ParseState;
};

export function readFunctionHeader(state: ParseState): HeaderResult {
  if (isFunctionKeyword(currentToken(state))) {
    return readFunctionKeywordHeader(state);
  } else {
    return readShCompatibleHeader(state);
  }
}

function readFunctionKeywordHeader(state: ParseState): HeaderResult {
  const afterKeyword = skipTrivia(advanceState(state));
  const options = readFunctionOptions(afterKeyword);
  const names = readFunctionNames(options.state);
  const parens = readOptionalParens(names.state);

  return {
    header: {
      form: 'functionKeyword',
      options: options.options,
      names: names.names,
      parentheses: parens.parentheses,
    },
    state: parens.state,
  };
}

function readFunctionOptions(state: ParseState): {
  readonly options: readonly OptionNode[];
  readonly state: ParseState;
} {
  const initial = { current: skipTrivia(state), collected: collectArray<OptionNode>() };

  return loop<
    typeof initial,
    {
      readonly options: readonly OptionNode[];
      readonly state: ParseState;
    }
  >(initial, (progress) => {
    const token = currentToken(progress.current);

    return token.kind === 'word' && token.value === '-T'
      ? again({
          current: skipTrivia(advanceState(progress.current)),
          collected: appendItems(progress.collected, createOptionNodeFromToken(token, null)),
        })
      : done({ options: progress.collected, state: progress.current });
  });
}

function readFunctionNames(state: ParseState): {
  readonly names: readonly WordNode[];
  readonly state: ParseState;
} {
  const initial = { current: skipTrivia(state), collected: collectArray<WordNode>() };

  return loop<
    typeof initial,
    {
      readonly names: readonly WordNode[];
      readonly state: ParseState;
    }
  >(initial, (progress) => {
    const token = currentToken(progress.current);

    return token.kind === 'word' && !isFunctionKeyword(token)
      ? again({
          current: skipTrivia(advanceState(progress.current)),
          collected: appendItems(progress.collected, createWordNode(token)),
        })
      : done({ names: progress.collected, state: progress.current });
  });
}

function readOptionalParens(state: ParseState): ParenthesesResult {
  const current = skipTrivia(state);
  const openParen = currentToken(current);

  if (!isOperator(openParen, 'leftParen')) {
    return {
      parentheses: null,
      state: current,
    };
  } else {
    return readCloseParen(current, openParen);
  }
}

function readCloseParen(state: ParseState, openParen: Token): ParenthesesResult {
  const closeState = skipTrivia(advanceState(state));
  const closeParen = currentToken(closeState);

  if (isOperator(closeParen, 'rightParen')) {
    return {
      parentheses: { open: openParen.range, close: closeParen.range },
      state: advanceState(closeState),
    };
  } else {
    const diagnosed = addDiagnostic({
      state: closeState,
      kind: 'missingClosingParen',
      message: 'Missing closing parenthesis in function definition',
      tokens: [openParen],
    });

    return {
      parentheses: { open: openParen.range, close: null },
      state: diagnosed,
    };
  }
}

function readShCompatibleHeader(state: ParseState): HeaderResult {
  const names = readFunctionNames(state);
  const parens = readOptionalParens(names.state);

  return {
    header: { form: 'shCompatible', names: names.names, parentheses: parens.parentheses },
    state: parens.state,
  };
}

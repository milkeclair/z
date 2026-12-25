import { again, done, loop } from '../../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../../util/stack';
import type { CaseArmNode, WordNode } from '../../../ast';
import { isOperator } from '../../../token';
import type { CommandReaders, ReadWord } from '../../readers';
import type { NodeResult, ParseState } from '../../state';
import { addDiagnostic, advanceState, currentToken, skipTrivia } from '../../state';
import { endAt, isWordStart, skipCommandTerm, takeKeyword } from './syntax';
import type { CompoundContents } from './types';

function readSubject(state: ParseState, readWord: ReadWord): NodeResult<WordNode | null> {
  const current = skipTrivia(state);

  return isWordStart(current)
    ? readWord(current)
    : {
        node: null,
        state: addDiagnostic({
          state: current,
          kind: 'unexpectedToken',
          message: 'Expected case subject',
          tokens: [currentToken(current)],
        }),
      };
}

function readPatterns(
  state: ParseState,
  readWord: ReadWord,
): {
  readonly patterns: readonly WordNode[];
  readonly state: ParseState;
} {
  const initial: { readonly current: ParseState; readonly patterns: Stack<WordNode> | null } = {
    current: state,
    patterns: null,
  };

  return loop<
    typeof initial,
    {
      readonly patterns: readonly WordNode[];
      readonly state: ParseState;
    }
  >(initial, (progress) => {
    const token = currentToken(progress.current);

    if (token.kind === 'eof' || isOperator(token, 'rightParen')) {
      return done({
        patterns: Array.from(stackValues(progress.patterns)).toReversed(),
        state: progress.current,
      });
    }

    const word = isWordStart(progress.current) ? readWord(progress.current) : null;

    return again({
      current: skipTrivia(word?.state ?? advanceState(progress.current)),
      patterns: word ? pushStack(word.node, progress.patterns) : progress.patterns,
    });
  });
}

function readCaseArm(state: ParseState, context: CommandReaders): NodeResult<CaseArmNode> {
  const open = currentToken(state);
  const patterns = readPatterns(
    isOperator(open, 'leftParen') ? advanceState(state) : state,
    context.readWord,
  );
  const diagnosed =
    patterns.patterns.length === 0
      ? addDiagnostic({
          state: patterns.state,
          kind: 'unexpectedToken',
          message: 'Expected case pattern',
          tokens: [currentToken(patterns.state)],
        })
      : patterns.state;
  const current = isOperator(currentToken(diagnosed), 'rightParen')
    ? advanceState(diagnosed)
    : diagnosed;
  const body = context.parseNestedList(
    current,
    (token) =>
      endAt('esac')(token) ||
      isOperator(token, 'doubleSemicolon') ||
      isOperator(token, 'caseFallthrough') ||
      isOperator(token, 'caseContinue'),
  );

  const close = currentToken(body.state);
  const terminator: CaseArmNode['terminator'] =
    close.value === ';;' || close.value === ';&' || close.value === ';|'
      ? { range: close.range, operator: close.value }
      : null;

  return {
    node: {
      kind: 'caseArm',
      range: { start: open.range.start, end: terminator?.range.end ?? body.node.range.end },
      patterns: patterns.patterns,
      body: body.node,
      terminator,
    },
    state: body.state,
  };
}

export function readCaseBody(
  state: ParseState,
  context: CommandReaders,
): NodeResult<CompoundContents> {
  const subject = readSubject(state, context.readWord);
  const afterIn = skipCommandTerm(takeKeyword(skipCommandTerm(subject.state), 'in').state);
  const initial: { readonly current: ParseState; readonly arms: Stack<CaseArmNode> | null } = {
    current: afterIn,
    arms: null,
  };
  const parsed = loop<typeof initial, typeof initial>(initial, (progress) => {
    if (endAt('esac')(currentToken(progress.current))) {
      return done(progress);
    }

    const arm = readCaseArm(progress.current, context);
    const arms = pushStack(arm.node, progress.arms);

    return arm.node.terminator
      ? again({ current: skipCommandTerm(advanceState(arm.state)), arms })
      : done({ current: arm.state, arms });
  });

  return {
    node: {
      kind: 'caseCommand',
      subject: subject.node,
      arms: Array.from(stackValues(parsed.arms)).toReversed(),
    },
    state: parsed.current,
  };
}

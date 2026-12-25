import { again, done, loop } from '../../../../util/loop';
import { pushStack, type Stack, stackValues } from '../../../../util/stack';
import type { CaseArmNode, WordNode } from '../../../ast';
import { isOperator } from '../../../token';
import type { ReadWord } from '../../readers';
import { advanceState, currentToken } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import { skipCommandTerm } from '../../state/skipCommandTerm';
import { skipTrivia } from '../../state/trivia';
import type { NodeResult, ParseState, ReadInput, ReadTransition } from '../../state/types';
import { endAt, isWordStart, takeKeyword } from './syntax';
import type { CompoundContents, CompoundReaders } from './types';

function readSubject(subjectStart: ParseState, readWord: ReadWord): NodeResult<WordNode | null> {
  const current = skipTrivia(subjectStart);

  return isWordStart(current)
    ? readWord(current)
    : {
        node: null,
        nextState: addDiagnostic({
          parseState: current,
          kind: 'unexpectedToken',
          message: 'Expected case subject',
          tokens: [currentToken(current)],
        }),
      };
}

type PatternsRead = ReadTransition<{ readonly patterns: readonly WordNode[] }>;

function readPatterns(patternStart: ParseState, readWord: ReadWord): PatternsRead {
  const initial: { readonly current: ParseState; readonly patterns: Stack<WordNode> | null } = {
    current: patternStart,
    patterns: null,
  };

  return loop<typeof initial, PatternsRead>(initial, (progress) => {
    const token = currentToken(progress.current);

    if (token.kind === 'eof' || isOperator(token, 'rightParen')) {
      return done({
        patterns: Array.from(stackValues(progress.patterns)).toReversed(),
        nextState: progress.current,
      });
    }

    const word = isWordStart(progress.current) ? readWord(progress.current) : null;

    return again({
      current: skipTrivia(word?.nextState ?? advanceState(progress.current)),
      patterns: word ? pushStack(word.node, progress.patterns) : progress.patterns,
    });
  });
}

function readCaseArm({
  startState,
  readList,
  readWord,
}: ReadInput<CompoundReaders>): NodeResult<CaseArmNode> {
  const open = currentToken(startState);
  const patterns = readPatterns(
    isOperator(open, 'leftParen') ? advanceState(startState) : startState,
    readWord,
  );
  const diagnosed =
    patterns.patterns.length === 0
      ? addDiagnostic({
          parseState: patterns.nextState,
          kind: 'unexpectedToken',
          message: 'Expected case pattern',
          tokens: [currentToken(patterns.nextState)],
        })
      : patterns.nextState;
  const current = isOperator(currentToken(diagnosed), 'rightParen')
    ? advanceState(diagnosed)
    : diagnosed;
  const body = readList(
    current,
    (token) =>
      endAt('esac')(token) ||
      isOperator(token, 'doubleSemicolon') ||
      isOperator(token, 'caseFallthrough') ||
      isOperator(token, 'caseContinue'),
  );

  const close = currentToken(body.nextState);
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
    nextState: body.nextState,
  };
}

export function readCaseBody({
  startState,
  readList,
  readWord,
}: ReadInput<CompoundReaders>): NodeResult<CompoundContents> {
  const subject = readSubject(startState, readWord);
  const afterIn = skipCommandTerm(takeKeyword(skipCommandTerm(subject.nextState), 'in').nextState);
  const initial: { readonly current: ParseState; readonly arms: Stack<CaseArmNode> | null } = {
    current: afterIn,
    arms: null,
  };
  const parsed = loop<typeof initial, typeof initial>(initial, (progress) => {
    if (endAt('esac')(currentToken(progress.current))) {
      return done(progress);
    }

    const arm = readCaseArm({ startState: progress.current, readList, readWord });
    const arms = pushStack(arm.node, progress.arms);

    return arm.node.terminator
      ? again({ current: skipCommandTerm(advanceState(arm.nextState)), arms })
      : done({ current: arm.nextState, arms });
  });

  return {
    node: {
      kind: 'caseCommand',
      subject: subject.node,
      arms: Array.from(stackValues(parsed.arms)).toReversed(),
    },
    nextState: parsed.current,
  };
}

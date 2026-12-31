import { again, done, loop } from '../../../../util/loop';
import { pushStack, type Stack, stackInsertionOrder } from '../../../../util/stack';
import type { CaseArmNode, WordNode } from '../../../ast';
import { isOperator } from '../../../token';
import { endAtKeyword } from '../../boundary/keywordEnd';
import { startsWord } from '../../boundary/wordStart';
import type { ReadWord } from '../../readers';
import { tokenCursor } from '../../state/cursor';
import { addDiagnostic } from '../../state/diagnostic';
import { skipCommandTerm } from '../../state/skipCommandTerm';
import { skipTrivia } from '../../state/trivia';
import type { NodeResult, ParseState, ReadInput, ReadTransition } from '../../state/types';
import { readRequiredWord } from './requiredWord';
import { takeKeyword } from './takeKeyword';
import type { CompoundContents, CompoundReaders } from './types';

const CaseEnd = endAtKeyword('esac');

type PatternsRead = ReadTransition<{ readonly patterns: readonly WordNode[] }>;

function readPatterns(patternStart: ParseState, readWord: ReadWord): PatternsRead {
  const initial: { readonly current: ParseState; readonly patterns: Stack<WordNode> | null } = {
    current: patternStart,
    patterns: null,
  };

  return loop<typeof initial, PatternsRead>(initial, (progress) => {
    const token = tokenCursor(progress.current).token;

    if (token.kind === 'eof' || isOperator(token, 'rightParen')) {
      return done({
        patterns: stackInsertionOrder(progress.patterns),
        nextState: progress.current,
      });
    }

    const word = startsWord(progress.current.source.tokens, progress.current.index)
      ? readWord(progress.current)
      : null;

    return again({
      current: skipTrivia(word?.nextState ?? tokenCursor(progress.current).advance()),
      patterns: word ? pushStack(word.node, progress.patterns) : progress.patterns,
    });
  });
}

function readCaseArm({
  startState,
  readList,
  readWord,
}: ReadInput<CompoundReaders>): NodeResult<CaseArmNode> {
  const open = tokenCursor(startState).token;
  const patterns = readPatterns(
    isOperator(open, 'leftParen') ? tokenCursor(startState).advance() : startState,
    readWord,
  );
  const diagnosed =
    patterns.patterns.length === 0
      ? addDiagnostic({
          parseState: patterns.nextState,
          kind: 'unexpectedToken',
          message: 'Expected case pattern',
          tokens: [tokenCursor(patterns.nextState).token],
        })
      : patterns.nextState;
  const current = isOperator(tokenCursor(diagnosed).token, 'rightParen')
    ? tokenCursor(diagnosed).advance()
    : diagnosed;
  const body = readList(
    current,
    (token) =>
      CaseEnd(token) ||
      isOperator(token, 'doubleSemicolon') ||
      isOperator(token, 'caseFallthrough') ||
      isOperator(token, 'caseContinue'),
  );

  const close = tokenCursor(body.nextState).token;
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
  const subject = readRequiredWord({
    startState: skipTrivia(startState),
    readWord,
    message: 'Expected case subject',
  });
  const afterIn = skipCommandTerm(takeKeyword(skipCommandTerm(subject.nextState), 'in').nextState);
  const initial: { readonly current: ParseState; readonly arms: Stack<CaseArmNode> | null } = {
    current: afterIn,
    arms: null,
  };
  const parsed = loop<typeof initial, typeof initial>(initial, (progress) => {
    if (CaseEnd(tokenCursor(progress.current).token)) {
      return done(progress);
    }

    const arm = readCaseArm({ startState: progress.current, readList, readWord });
    const arms = pushStack(arm.node, progress.arms);

    return arm.node.terminator
      ? again({ current: skipCommandTerm(tokenCursor(arm.nextState).advance()), arms })
      : done({ current: arm.nextState, arms });
  });

  return {
    node: {
      kind: 'caseCommand',
      subject: subject.node,
      arms: stackInsertionOrder(parsed.arms),
    },
    nextState: parsed.current,
  };
}

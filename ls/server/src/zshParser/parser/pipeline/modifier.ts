import { again, done, loop } from '../../../util/loop';
import type { PipelineModifierNode } from '../../ast';
import type { Token } from '../../lexer';
import { tokenCursor } from '../state/cursor';
import { addDiagnostic } from '../state/diagnostic';
import { skipTrivia } from '../state/trivia';
import type { ParseState, ReadTransition } from '../state/types';

type PipelineModifierResult = ReadTransition<{
  readonly modifier: PipelineModifierNode | null;
}>;

export function readPipelineModifier(startState: ParseState): PipelineModifierResult {
  const current = skipTrivia(startState);
  const position = tokenCursor(current);
  const token = position.token;
  const type = pipelineModifierType(token);

  if (!type) {
    return {
      modifier: null,
      nextState: current,
    };
  } else {
    return {
      modifier: {
        kind: 'pipelineModifier',
        range: token.range,
        type,
      },
      nextState: skipAdditionalModifiers(position.advance()),
    };
  }
}

function skipAdditionalModifiers(modifierEnd: ParseState): ParseState {
  return loop(skipTrivia(modifierEnd), (current) => {
    const token = tokenCursor(current).token;

    return pipelineModifierType(token)
      ? again(
          skipTrivia(
            tokenCursor(
              addDiagnostic({
                parseState: current,
                kind: 'unexpectedToken',
                message: `Multiple pipeline modifiers are not allowed: ${token.value}`,
                tokens: [token],
              }),
            ).advance(),
          ),
        )
      : done(current);
  });
}

function pipelineModifierType(token: Token): PipelineModifierNode['type'] | null {
  if (token.kind !== 'word') {
    return null;
  } else if (token.value === '!') {
    return 'bang';
  } else if (token.value === 'coproc') {
    return 'coproc';
  } else {
    return null;
  }
}

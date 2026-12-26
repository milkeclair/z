import type { OperatorKind, Token } from '../../../token';
import { isOperator } from '../../../token';
import { advanceHereDocs } from './hereDocumentQueueTransition';
import { type ExpansionOpening, expansionOpening } from './opening';
import { createLexicalContext, type LexicalContext, type LexicalKind } from './scope';

function enter({
  context,
  token,
  kind,
  close,
}: {
  readonly context: LexicalContext;
  readonly token: Token;
  readonly kind: LexicalKind;
  readonly close: OperatorKind;
}): LexicalContext {
  return {
    ...createLexicalContext(),
    kind,
    close,
    previous: token,
    parent: { ...context, previous: token },
  };
}

function braceContextKind({
  kind,
  opening,
  isAdjacent,
}: {
  readonly kind: LexicalKind;
  readonly opening: ExpansionOpening;
  readonly isAdjacent: boolean;
}): LexicalKind {
  if (opening === 'dollar' || kind === 'parameter') {
    return 'parameter';
  }

  return isAdjacent || kind === 'word' ? 'word' : 'command';
}

function parenthesisContextKind({
  kind,
  previousValue,
  opening,
  isAdjacent,
}: {
  readonly kind: LexicalKind;
  readonly previousValue: string | undefined;
  readonly opening: ExpansionOpening;
  readonly isAdjacent: boolean;
}): LexicalKind {
  if (opening !== 'none') {
    return 'command';
  }

  if (kind === 'arithmetic' || kind === 'math') {
    return 'math';
  }

  if (isAdjacent && previousValue?.endsWith('=')) {
    return 'array';
  }

  if (
    isAdjacent ||
    kind === 'word' ||
    kind === 'array' ||
    kind === 'parameter' ||
    kind === 'condition'
  ) {
    return 'word';
  }

  return 'command';
}

export function advanceLexicalContext(context: LexicalContext, token: Token): LexicalContext {
  if (token.kind === 'operator' && context.close === token.operatorKind && context.parent) {
    return { ...context.parent, previous: token };
  }

  const { kind, previous } = context;

  if (isOperator(token, 'arithmeticStart')) {
    return enter({ context, token, kind: 'arithmetic', close: 'arithmeticEnd' });
  }

  if (isOperator(token, 'conditionStart') && kind === 'command') {
    return enter({ context, token, kind: 'condition', close: 'conditionEnd' });
  }

  if (isOperator(token, 'leftBrace') || isOperator(token, 'leftParen')) {
    const offset = token.range.start.offset;
    const opening = expansionOpening(previous, offset);
    const isAdjacent = previous?.kind === 'word' && previous.range.end.offset === offset;

    if (isOperator(token, 'leftBrace')) {
      return enter({
        context,
        token,
        kind: braceContextKind({ kind, opening, isAdjacent }),
        close: 'rightBrace',
      });
    } else {
      return enter({
        context,
        token,
        kind: parenthesisContextKind({ kind, previousValue: previous?.value, opening, isAdjacent }),
        close: 'rightParen',
      });
    }
  }

  return {
    ...context,
    previous: token,
    hereDocuments: advanceHereDocs(context.hereDocuments, kind === 'command' ? token : null),
  };
}

import { horizontalWhitespaceEnd } from '../../util/horizontalWhitespaceEnd';
import { readDecimal } from '../../zshGrammar/decimal';
import { readVariableName } from '../../zshGrammar/variableName';
import type { CommentNode } from '../../zshParser/ast';
import { rangeWithinText } from '../../zshParser/source/rangeWithinText';
import { commentPayload } from '../comment';
import { parseCodeType } from './parameterType';
import type { ParameterDoc } from './types';

function parameterMarkerEnd(text: string, first: string): number | null {
  if (first === '@' || first === '*') {
    return 2;
  }

  return readDecimal(text, { start: 1 }) ?? readVariableName(text, { start: 1 });
}

type ParameterIdentity =
  | { readonly kind: 'positional'; readonly position: number }
  | { readonly kind: 'rest'; readonly name: '@' | '*' }
  | { readonly kind: 'named'; readonly name: string };

function parameterIdentity(name: string): ParameterIdentity | null {
  if (readDecimal(name) === name.length) {
    const position = Number(name);

    if (!Number.isSafeInteger(position) || position < 1) {
      return null;
    }

    return { kind: 'positional', position };
  }

  if (name === '@' || name === '*') {
    return { kind: 'rest', name };
  }

  return { kind: 'named', name };
}

export function parseParameter(comment: CommentNode): ParameterDoc | null {
  const payload = commentPayload(comment);
  const text = payload.text;

  if (!text.startsWith('$')) {
    return null;
  }

  const first = text[1] ?? '';
  const markerEnd = parameterMarkerEnd(text, first);

  if (markerEnd === null) {
    return null;
  }

  const name = text.slice(1, markerEnd);
  const optional = text[markerEnd] === '?';
  const beforeType = horizontalWhitespaceEnd(text, markerEnd + (optional ? 1 : 0));
  const annotation = text[beforeType] === '[' ? parseCodeType(text, beforeType) : null;
  const cursor = annotation ? horizontalWhitespaceEnd(text, annotation.end) : beforeType;

  if (text[cursor] !== ':') {
    return null;
  }

  const syntax = {
    range: comment.range,
    raw: comment.text,
    markerRange: rangeWithinText(comment, { start: payload.start, end: payload.start + markerEnd }),
  };
  const details = {
    optional,
    description: text.slice(cursor + 1).trim(),
    code: annotation?.literalValues ?? null,
  };

  const identity = parameterIdentity(name);

  return identity ? { syntax, parameter: { ...details, ...identity } } : null;
}

import { horizontalWhitespaceEnd } from '../../util/horizontalWhitespaceEnd';
import { readDecimal } from '../../zshGrammar/decimal';
import { readVariableName } from '../../zshGrammar/variableName';
import type { CommentNode } from '../../zshParser/ast';
import { rangeWithinText } from '../../zshParser/source/rangeWithinText';
import { commentPayload } from '../comment';
import { parseCodeType } from './parameterType';
import type { ClassReferenceType, ParameterDoc } from './types';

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

function parseClassType(
  text: string,
  start: number,
): { readonly type: ClassReferenceType; readonly end: number } | null {
  const match = /^\[([A-Za-z_][A-Za-z_0-9]*)<(read|write|owner)>\]/.exec(text.slice(start));
  const access = match?.[2];

  if (!match || (access !== 'read' && access !== 'write' && access !== 'owner')) {
    return null;
  }

  return { type: { className: match[1], access }, end: start + match[0].length };
}

function parameterAnnotation({
  text,
  start,
  first,
}: {
  readonly text: string;
  readonly start: number;
  readonly first: string;
}) {
  const annotation = text[start] === '[' ? parseCodeType(text, start) : null;
  const reference =
    !annotation && first !== '@' && first !== '*' ? parseClassType(text, start) : null;
  const end = annotation?.end ?? reference?.end ?? start;

  return {
    cursor: horizontalWhitespaceEnd(text, end),
    annotation: annotation
      ? { code: annotation.literalValues }
      : { code: null, classReference: reference?.type },
  };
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
  const { cursor, annotation } = parameterAnnotation({ text, start: beforeType, first });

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
    annotation,
    description: text.slice(cursor + 1).trim(),
  };

  const identity = parameterIdentity(name);

  return identity ? { syntax, parameter: { ...details, ...identity } } : null;
}

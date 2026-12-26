import { isHorizontalWhitespace } from './isHorizontalWhitespace';
import { textWhileEnd } from './textWhileEnd';

export function horizontalWhitespaceEnd(text: string, start: number): number {
  return textWhileEnd({ text, start }, isHorizontalWhitespace);
}

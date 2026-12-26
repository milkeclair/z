import type { SourcePosition } from './location';

/** 一つのUTF-16単位を進め、CRLFは最後のLFで一つの改行として扱う。 */
export function advancePosition(
  position: SourcePosition,
  { character, nextCharacter }: { readonly character: string; readonly nextCharacter: string },
): SourcePosition {
  const newline = character === '\n' || (character === '\r' && nextCharacter !== '\n');

  return {
    offset: position.offset + 1,
    line: newline ? position.line + 1 : position.line,
    character: newline ? 0 : position.character + 1,
  };
}

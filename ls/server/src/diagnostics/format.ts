import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { again, done, loop } from '../util/loop';
import { pushStack, type Stack, stackValues } from '../util/stack';
import type { Token } from '../zshParser/lexer';
import type { SourcePosition } from '../zshParser/source/location';
import type { Diagnostics } from './type';

function emptyLineDiagnostic({
  text,
  lineIndex,
  tokenKind,
}: {
  readonly text: string;
  readonly lineIndex: number;
  readonly tokenKind: Token['kind'] | undefined;
}): Diagnostics | null {
  const syntaxSpace = tokenKind === 'whitespace' || tokenKind === 'newline' || tokenKind === 'eof';

  if (!syntaxSpace || text.trim() || (lineIndex !== 0 && text.length === 0)) {
    return null;
  }

  return {
    severity: DiagnosticSeverity.Warning,
    code: 'empty-line',
    range: {
      start: { line: lineIndex, character: 0 },
      end: { line: lineIndex, character: text.length },
    },
    message:
      lineIndex === 0
        ? 'File starts with an empty line.'
        : 'Line contains only whitespace characters.',
    source: 'z-ls',
  };
}

function scanEmptyLines(text: string, tokens: readonly Token[]): Stack<Diagnostics> | null {
  const initial: {
    readonly offset: number;
    readonly tokenIndex: number;
    readonly warnings: Stack<Diagnostics> | null;
  } = { offset: 0, tokenIndex: 0, warnings: null };
  const scanned = text.split('\n').reduce<typeof initial>((previous, physical, lineIndex) => {
    const line = physical.endsWith('\r') ? physical.slice(0, -1) : physical;
    const tokenIndex = loop(previous.tokenIndex, (index) =>
      index + 1 < tokens.length && tokens[index].range.end.offset <= previous.offset
        ? again(index + 1)
        : done(index),
    );
    const warning = emptyLineDiagnostic({
      text: line,
      lineIndex,
      tokenKind: tokens[tokenIndex]?.kind,
    });

    return {
      offset: previous.offset + physical.length + 1,
      tokenIndex,
      warnings: warning ? pushStack(warning, previous.warnings) : previous.warnings,
    };
  }, initial);

  return scanned.warnings;
}

function missingNewline(eof: SourcePosition): Diagnostics {
  const position = { line: eof.line, character: eof.character };

  return {
    severity: DiagnosticSeverity.Warning,
    code: 'final-newline',
    range: { start: position, end: position },
    message: 'File does not end with a newline.',
    source: 'z-ls',
  };
}

export function formatDiagnostics({
  tokens,
  eof,
}: {
  readonly tokens: readonly Token[];
  readonly eof: SourcePosition;
}): readonly Diagnostics[] {
  const text = tokens.map((token) => token.value).join('');

  if (!text) {
    return [];
  }

  const warnings = scanEmptyLines(text, tokens);
  const completed = text.endsWith('\n') ? warnings : pushStack(missingNewline(eof), warnings);

  return Array.from(stackValues(completed)).toReversed();
}

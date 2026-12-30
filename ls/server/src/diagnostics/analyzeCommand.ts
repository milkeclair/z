import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { documentedParameters } from '../functionResolution/documentedParameters';
import type { TargetResolver } from '../functionResolution/resolveDefinition';
import { protocolRange } from '../protocol/range';
import { commandDispatch } from '../shellSemantics/commandDispatch';
import { literalWord } from '../shellSemantics/literalWord';
import type { FunctionDefinitionNode, SimpleCommandSyntax } from '../zshParser/ast';
import type { SourceRange } from '../zshParser/source/location';
import { argumentDiagnostics, type CallArguments } from './argumentDiagnostics';
import type { IgnoreControls } from './controls';
import { isAliasReference } from './isAliasReference';
import { isKnownCommand } from './isKnownCommand';
import type { ResolutionContext } from './resolutionContext';
import type { Diagnostics } from './type';
import { uncertainWord } from './uncertainWord';

type CommandAnalysis = {
  readonly target: FunctionDefinitionNode | null;
  readonly diagnostics: readonly Diagnostics[];
};

type ReportPolicy = {
  readonly mapRange: (range: SourceRange) => SourceRange;
  readonly incomplete: boolean;
  readonly ignores?: IgnoreControls;
};

export type AnalysisContext = {
  readonly resolve: TargetResolver;
  readonly resolution: ResolutionContext;
  readonly report: ReportPolicy;
};

function checkedArguments({
  call,
  parameters,
  context: { resolution, report },
}: {
  readonly call: CallArguments;
  readonly parameters: ReturnType<typeof documentedParameters>;
  readonly context: AnalysisContext;
}): readonly Diagnostics[] {
  if (report.incomplete) {
    return [];
  }

  return argumentDiagnostics({
    call,
    parameters,
    context: resolution,
    mapRange: report.mapRange,
  }).filter((diagnostic) => !report.ignores?.matches(call.range.start.line, diagnostic.code));
}

/** 一つのcommandの解決と診断は、他のcommandの蓄積結果に依存しない。 */
export function analyzeCommand(
  syntax: Pick<SimpleCommandSyntax, 'commandName' | 'precommandModifiers' | 'arguments'>,
  context: AnalysisContext,
): CommandAnalysis | null {
  const word = syntax.commandName?.word;
  const name = word && literalWord(word);

  if (
    !word ||
    !name ||
    (word.quoteKind === 'none' && word.raw.startsWith('=')) ||
    uncertainWord(word, context.resolution)
  ) {
    return null;
  }

  const dispatch = commandDispatch(syntax.precommandModifiers);

  if (
    dispatch.inspect ||
    isAliasReference({ value: name, raw: word.raw, quoteKind: word.quoteKind }, context.resolution)
  ) {
    return null;
  }

  const allowsFunction = dispatch.mode === 'default';
  const target = allowsFunction ? context.resolve(name, word.range.start.offset) : undefined;

  if (target) {
    return {
      target,
      diagnostics: checkedArguments({
        call: { words: syntax.arguments, range: word.range },
        parameters: documentedParameters(target),
        context,
      }),
    };
  }

  if (allowsFunction && context.resolution.declarations.autoloads.has(name)) {
    return null;
  }

  const unknown =
    isKnownCommand({ name, dispatch, context: context.resolution }) === false &&
    !context.report.ignores?.matches(word.range.start.line, 'undefined-command');

  return unknown
    ? {
        target: null,
        diagnostics: [
          {
            severity: DiagnosticSeverity.Error,
            code: 'undefined-command',
            range: protocolRange(context.report.mapRange(word.range)),
            source: 'z-ls',
            message: `${name} is not defined in the project or shell environment.`,
          },
        ],
      }
    : null;
}

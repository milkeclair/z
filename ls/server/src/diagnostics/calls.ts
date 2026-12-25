import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { documentedParameters } from '../functionResolution/documentedParameters';
import type { DefinitionProject } from '../functionResolution/project';
import {
  type CallScope,
  createDefinitionResolver,
  type TargetResolver,
} from '../functionResolution/resolveDefinition';
import { protocolRange } from '../protocol/range';
import { functionCommand } from '../shellSemantics/functionCommand';
import { literalWord } from '../shellSemantics/literalWord';
import { pushStack, type Stack, stackValues } from '../util/stack';
import type { FunctionDefinitionNode, SimpleCommandNode } from '../zshParser/ast';
import type { SourceRange } from '../zshParser/source/location';
import { argumentDiagnostics } from './argumentDiagnostics';
import type { CallSource } from './callSource';
import { isAliasReference, isKnownShellCommand, type ResolutionContext } from './commandResolution';
import type { IgnoreControls } from './controls';
import { ignored } from './controls';
import type { Diagnostics } from './type';
import { uncertainWord } from './uncertainWord';

type CallAnalysisOptions = {
  readonly scopes?: readonly CallScope[];
  readonly mapRange?: (range: SourceRange) => SourceRange;
  readonly ignores?: IgnoreControls;
};

type CallAnalysis = {
  readonly diagnostics: readonly Diagnostics[];
  readonly targets: ReadonlyMap<SimpleCommandNode, FunctionDefinitionNode>;
};

type CommandAnalysis = {
  readonly target: FunctionDefinitionNode | null;
  readonly diagnostics: readonly Diagnostics[];
};

type AnalysisContext = {
  readonly resolve: TargetResolver;
  readonly resolution: ResolutionContext;
  readonly mapRange: (range: SourceRange) => SourceRange;
  readonly incomplete: boolean;
  readonly ignores?: IgnoreControls;
};

/** 一つのcommandの解決と診断は、他のcommandの蓄積結果に依存しない。 */
function analyzeCommand(
  command: SimpleCommandNode,
  context: AnalysisContext,
): CommandAnalysis | null {
  const word = command.syntax.commandName?.word;
  const name = word && literalWord(word);

  if (
    !word ||
    !name ||
    (word.quoteKind === 'none' && word.raw.startsWith('=')) ||
    uncertainWord(word, context.resolution)
  ) {
    return null;
  }

  const inspect = command.syntax.precommandModifiers.some(
    (modifier) =>
      modifier.type === 'command' &&
      modifier.options.some((option) => option.name.includes('v') || option.name.includes('V')),
  );

  if (inspect || isAliasReference(name, word, context.resolution)) {
    return null;
  }

  const allowsFunction = functionCommand(command);
  const target = allowsFunction ? context.resolve(name, word.range.start.offset) : undefined;

  if (target) {
    const diagnostics = context.incomplete
      ? []
      : argumentDiagnostics({
          call: {
            words: command.syntax.arguments,
            range: command.syntax.commandName?.range ?? command.range,
          },
          parameters: documentedParameters(target),
          context: context.resolution,
          mapRange: context.mapRange,
        }).filter(
          (diagnostic) =>
            !context.ignores || !ignored(context.ignores, word.range.start.line, diagnostic.code),
        );

    return { target, diagnostics };
  }

  if (allowsFunction && context.resolution.declarations.autoloads.has(name)) {
    return null;
  }

  const unknown =
    isKnownShellCommand(name, command, context.resolution) === false &&
    (!context.ignores || !ignored(context.ignores, word.range.start.line, 'undefined-command'));

  return unknown
    ? {
        target: null,
        diagnostics: [
          {
            severity: DiagnosticSeverity.Error,
            code: 'undefined-command',
            range: protocolRange(context.mapRange(word.range)),
            source: 'z-ls',
            message: `${name} is not defined in the project or shell environment.`,
          },
        ],
      }
    : null;
}

type ResolvedTarget = readonly [SimpleCommandNode, FunctionDefinitionNode];

type AnalysisProgress = {
  readonly diagnostics: Stack<readonly Diagnostics[]> | null;
  readonly targets: Stack<ResolvedTarget> | null;
};

/** 解決済みの関数参照をコード引数の解析でも再利用し、報告する位置だけを変換する。 */
export function analyzeCalls({
  project,
  source,
  options = {},
}: {
  readonly project: DefinitionProject;
  readonly source: CallSource;
  readonly options?: CallAnalysisOptions;
}): CallAnalysis {
  const analysis: AnalysisContext = {
    resolve: createDefinitionResolver({
      project,
      file: source.file,
      scopes: options.scopes ?? [],
    }),
    resolution: source.context,
    mapRange: options.mapRange ?? ((range) => range),
    incomplete:
      source.file.analysis.diagnostics.lexer.length > 0 ||
      source.file.analysis.diagnostics.parser.length > 0,
    ignores: options.ignores,
  };
  const result = source.calls.reduce<AnalysisProgress>(
    (previous, command) => {
      const resolved = analyzeCommand(command, analysis);

      if (!resolved) {
        return previous;
      }

      return {
        diagnostics: resolved.diagnostics.length
          ? pushStack(resolved.diagnostics, previous.diagnostics)
          : previous.diagnostics,
        targets: resolved.target
          ? pushStack<ResolvedTarget>([command, resolved.target], previous.targets)
          : previous.targets,
      };
    },
    { diagnostics: null, targets: null },
  );

  return {
    diagnostics: Array.from(stackValues(result.diagnostics)).toReversed().flat(),
    targets: new Map(Array.from(stackValues(result.targets)).toReversed()),
  };
}

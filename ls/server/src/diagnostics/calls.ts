import { DiagnosticSeverity } from 'vscode-languageserver/node';
import { documentedParameters } from '../functionResolution/documentedParameters';
import type { DefinitionProject } from '../functionResolution/project';
import {
  type CallScope,
  createDefinitionResolver,
  type TargetResolver,
} from '../functionResolution/resolveDefinition';
import { protocolRange } from '../protocol/range';
import { commandDispatch } from '../shellSemantics/commandDispatch';
import { literalWord } from '../shellSemantics/literalWord';
import type {
  FunctionDefinitionNode,
  SimpleCommandNode,
  SimpleCommandSyntax,
} from '../zshParser/ast';
import type { SourceRange } from '../zshParser/source/location';
import { argumentDiagnostics, type CallArguments } from './argumentDiagnostics';
import type { CallSource } from './callSource';
import { type ClassCommandTarget, createClassAnalysis } from './classAnalysis';
import type { IgnoreControls } from './controls';
import { isAliasReference } from './isAliasReference';
import { isKnownCommand } from './isKnownCommand';
import type { ResolutionContext } from './resolutionContext';
import type { Diagnostics } from './type';
import { uncertainWord } from './uncertainWord';

type CallAnalysisOptions = {
  readonly scopes?: readonly CallScope[];
  readonly mapRange?: (range: SourceRange) => SourceRange;
  readonly ignores?: IgnoreControls;
};

type CallAnalysis = {
  readonly classTargets: ReadonlyMap<SimpleCommandNode, readonly ClassCommandTarget[]>;
  readonly diagnostics: readonly Diagnostics[];
  readonly targets: ReadonlyMap<SimpleCommandNode, FunctionDefinitionNode>;
};

type CommandAnalysis = {
  readonly target: FunctionDefinitionNode | null;
  readonly diagnostics: readonly Diagnostics[];
};

type ReportPolicy = {
  readonly mapRange: (range: SourceRange) => SourceRange;
  readonly incomplete: boolean;
  readonly ignores?: IgnoreControls;
};

type AnalysisContext = {
  readonly resolve: TargetResolver;
  readonly resolution: ResolutionContext;
  readonly report: ReportPolicy;
};

function checkedArguments({
  call,
  target,
  resolution,
  report,
}: {
  readonly call: CallArguments;
  readonly target: FunctionDefinitionNode;
  readonly resolution: ResolutionContext;
  readonly report: ReportPolicy;
}): readonly Diagnostics[] {
  if (report.incomplete) {
    return [];
  }

  return argumentDiagnostics({
    call,
    parameters: documentedParameters(target),
    context: resolution,
    mapRange: report.mapRange,
  }).filter((diagnostic) => !report.ignores?.matches(call.range.start.line, diagnostic.code));
}

/** 一つのcommandの解決と診断は、他のcommandの蓄積結果に依存しない。 */
function analyzeCommand(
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
        target,
        resolution: context.resolution,
        report: context.report,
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
    report: {
      mapRange: options.mapRange ?? ((range) => range),
      incomplete:
        source.file.analysis.diagnostics.lexer.length > 0 ||
        source.file.analysis.diagnostics.parser.length > 0,
      ignores: options.ignores,
    },
  };

  return collectCalls(source, analysis, options);
}

function collectCalls(
  source: CallSource,
  analysis: AnalysisContext,
  options: CallAnalysisOptions,
): CallAnalysis {
  const diagnostics: Diagnostics[] = [];
  const targets = new Map<SimpleCommandNode, FunctionDefinitionNode>();

  const classes = createClassAnalysis({
    source,
    resolve: analysis.resolve,
    incomplete: analysis.report.incomplete,
    scopes: options.scopes ?? [],
  });
  const classTargets = new Map<SimpleCommandNode, readonly ClassCommandTarget[]>();

  for (const command of source.calls) {
    const member = classes.member(command);

    if (member) {
      if ('code' in member) {
        diagnostics.push(...classes.report(command, member, options));
      } else {
        classTargets.set(command, [member]);
      }

      continue;
    }

    const resolved = analyzeCommand(command.syntax, analysis);

    if (!resolved) {
      continue;
    }

    diagnostics.push(...classes.diagnostics(command, resolved, options));

    if (resolved.target) {
      targets.set(command, resolved.target);
    }
  }

  return { diagnostics, targets, classTargets };
}

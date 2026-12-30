import type { DefinitionProject } from '../functionResolution/project';
import { type CallScope, createDefinitionResolver } from '../functionResolution/resolveDefinition';
import type { FunctionDefinitionNode, SimpleCommandNode } from '../zshParser/ast';
import type { SourceRange } from '../zshParser/source/location';
import { type AnalysisContext, analyzeCommand } from './analyzeCommand';
import type { CallSource } from './callSource';
import { createClassAnalysis } from './classAnalysis';
import type { IgnoreControls } from './controls';
import type { ClassCommandTarget } from './memberTarget';
import type { Diagnostics } from './type';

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

  return collectCalls({ source, analysis, options });
}

function collectCalls({
  source,
  analysis,
  options,
}: {
  readonly source: CallSource;
  readonly analysis: AnalysisContext;
  readonly options: CallAnalysisOptions;
}): CallAnalysis {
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
        diagnostics.push(...classes.report({ command, issue: member, options }));
      } else {
        classTargets.set(command, [member]);
      }

      continue;
    }

    const resolved = analyzeCommand(command.syntax, analysis);

    if (!resolved) {
      continue;
    }

    diagnostics.push(...classes.diagnostics({ command, resolved, options }));

    if (resolved.target) {
      targets.set(command, resolved.target);
    }
  }

  return { diagnostics, targets, classTargets };
}

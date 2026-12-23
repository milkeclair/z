import { DiagnosticSeverity } from "vscode-languageserver/node";
import {
	analyzeCalls,
	type CallScope,
	type ResolutionContext,
} from "../diagnostics/calls";
import {
	collectIgnoreControls,
	type IgnoreControls,
} from "../diagnostics/controls";
import { collectFileFacts, type Declarations } from "../diagnostics/facts";
import { ignored } from "../diagnostics/ignored";
import type { Diagnostics } from "../diagnostics/type";
import type { FunctionSnapshot } from "../refreshFunctions/main";
import { projectFileFunctions } from "../refreshFunctions/projection";
import type { FunctionTargets } from "../refreshFunctions/target";
import { protocolRange } from "../resolution/protocolRange";
import { again } from "../util/again";
import { appendItems } from "../util/appendItems";
import { collectArray } from "../util/collectArray";
import { done } from "../util/done";
import { loop } from "../util/loop";
import type { ZshFileHydration } from "../zshHydrator";
import { hydrateFile } from "../zshHydrator/fileHydration";
import type { SimpleCommandNode, WordNode } from "../zshParser/ast";
import { type CodeArgument, codeArguments } from "./arguments";
import { codeRange } from "./codeRange";
import type { DecodedLiteral } from "./literal";
import { MAX_CODE_TEXT } from "./maxCodeText";
import { type CodeSourceMap, createSourceMap } from "./sourceMap";
import { textLineStarts } from "./textLineStarts";

type ProgramSource = {
	readonly content: string;
	readonly lineStarts: readonly number[];
	readonly word: WordNode;
	readonly literal: DecodedLiteral;
	readonly prefix: string;
};

export type CodeProgram = {
	readonly scope: {
		readonly file: ZshFileHydration;
		readonly root: ZshFileHydration;
		readonly targets: FunctionTargets;
	};
	readonly sourceText: ProgramSource;
	readonly mapping: {
		readonly source: CodeSourceMap;
		readonly localSource: CodeSourceMap;
	};
	readonly nesting: {
		readonly parent?: CodeProgram;
		readonly complete: boolean;
		readonly depth: number;
	};
};

type Pending = {
	readonly file: ZshFileHydration;
	readonly scope: {
		readonly calls: readonly SimpleCommandNode[];
		readonly context: ResolutionContext;
		readonly scopes: readonly CallScope[];
	};
	readonly program?: CodeProgram;
	readonly depth: number;
};

const MAX_CODE_DEPTH = 32;

/** 内側の定義を公開索引へ加えず、表示位置だけを元のファイルへ対応付ける。 */
function programTargets({
	file,
	source,
	name,
}: {
	readonly file: ZshFileHydration;
	readonly source: CodeSourceMap;
	readonly name: string;
}): FunctionTargets {
	return new Map(
		[...projectFileFunctions(file).targets].map(([key, targets]) => [
			key,
			targets.map((target) => ({
				...target,
				source,
				info: {
					...target.info,
					file: name,
					line:
						codeRange(source, target.location.nameNode.range).start.line + 1,
				},
			})),
		]),
	);
}

type AnalysisProgress = {
	readonly pending: ReadonlyArray<Pending>;
	readonly textBudget: number;
	readonly diagnostics: ReadonlyArray<Diagnostics>;
	readonly programs: ReadonlyArray<CodeProgram>;
};

type ExpansionContext = {
	readonly parentScope: {
		readonly root: ZshFileHydration;
		readonly current: Pending;
		readonly ignores: IgnoreControls | undefined;
	};
	readonly maxDepth: number;
	readonly complete: boolean;
	readonly sourceMap: CodeSourceMap | undefined;
};

function embeddedSyntax(program: CodeProgram): readonly Diagnostics[] {
	if (!program.nesting.complete) {
		return [];
	}

	const child = program.scope.file;
	const controls = collectIgnoreControls(child);
	const syntax = [
		...child.diagnostics.lexerDiagnostics.map((diagnostic) => ({
			...diagnostic,
			source: "z-ls/lexer",
		})),
		...child.diagnostics.parserDiagnostics.map((diagnostic) => ({
			...diagnostic,
			source: "z-ls/parser",
		})),
		...child.diagnostics.hydrationDiagnostics.map((diagnostic) => ({
			...diagnostic,
			source: "z-ls/documentation",
		})),
	];

	return syntax
		.filter(
			(diagnostic) =>
				!ignored({
					controls,
					line: diagnostic.range.start.line,
					code: diagnostic.kind,
				}),
		)
		.map(
			(diagnostic): Diagnostics => ({
				severity:
					diagnostic.source === "z-ls/documentation"
						? DiagnosticSeverity.Warning
						: DiagnosticSeverity.Error,
				code: diagnostic.kind,
				range: protocolRange(
					codeRange(program.mapping.source, diagnostic.range),
				),
				message: diagnostic.message,
				source: diagnostic.source,
			}),
		);
}

function inheritedContext(
	parent: ResolutionContext,
	declarations: Declarations,
): ResolutionContext {
	return {
		...parent,
		aliasesByKind: {
			aliases: declarations.aliasesByKind.aliases.size
				? new Set([
						...parent.aliasesByKind.aliases,
						...declarations.aliasesByKind.aliases,
					])
				: parent.aliasesByKind.aliases,
			globalAliases: declarations.aliasesByKind.globalAliases.size
				? new Set([
						...parent.aliasesByKind.globalAliases,
						...declarations.aliasesByKind.globalAliases,
					])
				: parent.aliasesByKind.globalAliases,
			suffixAliases: declarations.aliasesByKind.suffixAliases.size
				? new Set([
						...parent.aliasesByKind.suffixAliases,
						...declarations.aliasesByKind.suffixAliases,
					])
				: parent.aliasesByKind.suffixAliases,
		},
		autoloads: declarations.autoloads.size
			? new Set([...parent.autoloads, ...declarations.autoloads])
			: parent.autoloads,
		builtins: declarations.builtins.size
			? new Set([...parent.builtins, ...declarations.builtins])
			: parent.builtins,
	};
}

function expandArgument({
	progress,
	argument,
	context,
}: {
	readonly progress: AnalysisProgress;
	readonly argument: CodeArgument;
	readonly context: ExpansionContext;
}): AnalysisProgress {
	const {
		parentScope: { current, root, ignores },
		maxDepth,
		complete,
		sourceMap,
	} = context;

	if (argument.kind === "limit" || current.depth >= maxDepth) {
		const report =
			complete &&
			(!ignores ||
				!ignored({
					controls: ignores,
					line: argument.word.range.start.line,
					code: "embedded-analysis-limit",
				}));

		return report
			? {
					...progress,
					diagnostics: appendItems(progress.diagnostics, {
						severity: DiagnosticSeverity.Warning,
						code: "embedded-analysis-limit",
						source: "z-ls",
						range: protocolRange(
							sourceMap
								? codeRange(sourceMap, argument.word.range)
								: argument.word.range,
						),
						message: "Embedded code exceeds the analysis budget.",
					}),
				}
			: progress;
	}

	const source = createSourceMap({
		word: argument.word,
		literal: argument.source,
		parent: sourceMap,
	});
	const localSource = sourceMap
		? createSourceMap({ word: argument.word, literal: argument.source })
		: source;
	const child = hydrateFile({
		sourceFile: root.origin.sourceFile,
		file:
			current.file.origin.file + "#code:" + argument.word.range.start.offset,
		content: argument.source.text,
	});
	const program: CodeProgram = {
		scope: {
			file: child,
			root,
			targets: programTargets({ file: child, source, name: root.origin.file }),
		},
		sourceText: {
			content: argument.source.text,
			lineStarts: textLineStarts(argument.source.text),
			word: argument.word,
			literal: argument.source,
			prefix: argument.prefix,
		},
		mapping: { source, localSource },
		nesting: {
			parent: current.program,
			complete: complete && !argument.source.unterminated,
			depth: current.depth + 1,
		},
	};
	const facts = collectFileFacts(child);

	const pending: Pending = {
		file: child,
		scope: {
			calls: facts.calls,
			context: inheritedContext(current.scope.context, facts.declarations),
			scopes: [
				{ file: current.file, offset: argument.word.range.start.offset },
				...current.scope.scopes,
			],
		},
		program,
		depth: current.depth + 1,
	};

	return {
		...progress,
		programs: appendItems(progress.programs, program),
		diagnostics: progress.diagnostics.concat(embeddedSyntax(program)),
		pending: appendItems(progress.pending, pending),
	};
}

/** 明示スタックと文字数上限を共有し、診断と編集に使う埋め込みASTを一度だけ生成する。 */
type EmbeddedAnalysisInput = {
	readonly snapshot: FunctionSnapshot;
	readonly file: ZshFileHydration;
	readonly calls: readonly SimpleCommandNode[];
	readonly context: ResolutionContext;
	readonly limits?: {
		readonly maxDepth?: number;
		readonly maxText?: number;
	};
};

export function analyzeEmbeddedCode({
	snapshot,
	file,
	calls,
	context,
	limits = {},
}: EmbeddedAnalysisInput): {
	readonly diagnostics: readonly Diagnostics[];
	readonly programs: readonly CodeProgram[];
} {
	const maxDepth = limits.maxDepth ?? MAX_CODE_DEPTH;
	const initial: AnalysisProgress = {
		pending: collectArray([
			{ file, scope: { calls, context, scopes: [] }, depth: 0 },
		]),
		diagnostics: collectArray(),
		programs: collectArray(),
		textBudget: limits.maxText ?? MAX_CODE_TEXT,
	};

	return loop<
		AnalysisProgress,
		{
			readonly diagnostics: readonly Diagnostics[];
			readonly programs: readonly CodeProgram[];
		}
	>(initial, (stepState) => {
		const current = stepState.pending.at(-1);

		if (!current) {
			return done({
				diagnostics: stepState.diagnostics,
				programs: stepState.programs,
			});
		}

		const sourceMap = current.program?.mapping.source;
		const complete = current.program?.nesting.complete ?? true;
		const ignores = sourceMap ? collectIgnoreControls(current.file) : undefined;
		const analysis = analyzeCalls({
			snapshot,
			file: current.file,
			commands: current.scope.calls,
			context: current.scope.context,
			options: {
				scopes: current.scope.scopes,
				mapRange: sourceMap
					? (range) => codeRange(sourceMap, range)
					: undefined,
				ignores,
			},
		});
		const reported: AnalysisProgress = {
			...stepState,
			pending: stepState.pending.slice(0, -1),
			diagnostics: complete
				? stepState.diagnostics.concat(analysis.diagnostics)
				: stepState.diagnostics,
		};

		const next = [...analysis.targets].reduce((progress, [command, target]) => {
			const batch = codeArguments({
				command,
				target,
				context: current.scope.context,
				maxText: progress.textBudget,
				allowUnterminated: true,
			});
			const bounded = {
				...progress,
				textBudget: progress.textBudget - batch.inspected,
			};

			return batch.arguments.reduce(
				(previous, argument) =>
					expandArgument({
						progress: previous,
						argument,
						context: {
							parentScope: { root: file, current, ignores },
							maxDepth,
							sourceMap,
							complete,
						},
					}),
				bounded,
			);
		}, reported);

		return again(next);
	});
}

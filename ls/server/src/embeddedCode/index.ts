import {
	analyzeCalls,
	type CallScope,
	type ResolutionContext,
} from "../diagnostics/calls";
import { collectIgnoreControls } from "../diagnostics/controls";
import type { Diagnostics } from "../diagnostics/type";
import type { FunctionSnapshot } from "../refreshFunctions/main";
import type { FunctionTargets } from "../refreshFunctions/target";
import { again } from "../util/again";
import { collectArray } from "../util/collectArray";
import { done } from "../util/done";
import { loop } from "../util/loop";
import type { ZshFileHydration } from "../zshHydrator";
import type { SimpleCommandNode, WordNode } from "../zshParser/ast";
import { codeArguments } from "./arguments";
import { codeRange } from "./codeRange";
import { expandArgument } from "./expandArgument";
import type { DecodedLiteral } from "./literal";
import { MAX_CODE_TEXT } from "./maxCodeText";
import type { CodeSourceMap } from "./sourceMap";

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

export type Pending = {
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

export type AnalysisProgress = {
	readonly pending: ReadonlyArray<Pending>;
	readonly textBudget: number;
	readonly diagnostics: ReadonlyArray<Diagnostics>;
	readonly programs: ReadonlyArray<CodeProgram>;
};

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

		const { sourceMap, complete, ignores, analysis } = analyzeProgram(
			current,
			snapshot,
		);
		const reported: AnalysisProgress = {
			...stepState,
			pending: stepState.pending.slice(0, -1),
			diagnostics: complete
				? stepState.diagnostics.concat(analysis.diagnostics)
				: stepState.diagnostics,
		};

		return again(
			expandTargets({
				targets: analysis.targets,
				reported,
				context: {
					parentScope: { root: file, current, ignores },
					maxDepth,
					sourceMap,
					complete,
				},
			}),
		);
	});
}

function expandTargets({
	targets,
	reported,
	context,
}: {
	readonly targets: ReadonlyMap<
		SimpleCommandNode,
		import("../zshParser/ast").FunctionDefinitionNode
	>;
	readonly reported: AnalysisProgress;
	readonly context: import("./expandArgument").ExpansionContext;
}) {
	const current = context.parentScope.current;

	return [...targets].reduce((progress, [command, target]) => {
		const batch = codeArguments({
			command,
			target,
			context: current.scope.context,
			maxText: progress.textBudget,
			allowUnterminated: true,
		});
		const bounded = {
			programs: progress.programs,
			pending: progress.pending,
			diagnostics: progress.diagnostics,
			textBudget: progress.textBudget - batch.inspected,
		};

		return batch.arguments.reduce(
			(previous, argument) =>
				expandArgument({
					progress: previous,
					argument,
					context,
				}),
			bounded,
		);
	}, reported);
}

function analyzeProgram(current: Pending, snapshot: FunctionSnapshot) {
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
			mapRange: sourceMap ? (range) => codeRange(sourceMap, range) : undefined,
			ignores,
		},
	});

	return { sourceMap, complete, ignores, analysis };
}

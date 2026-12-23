import type { FunctionSnapshot } from "../refreshFunctions/main";
import { literalWord } from "../refreshFunctions/word";
import { functionCommand } from "../resolution/functionCommand";
import { collectArray } from "../util/collectArray";
import { makeMap } from "../util/makeMap";
import { setEntry } from "../util/setEntry";
import type { ZshFileHydration } from "../zshHydrator";
import type {
	FunctionDefinitionNode,
	SimpleCommandNode,
} from "../zshParser/ast";
import type { SourceRange } from "../zshParser/lexer";
import { argumentDiagnostics } from "./argumentDiagnostics";
import { callResolver } from "./callResolver";
import { isAliasReference, type ResolutionContext } from "./commandResolution";
import type { IgnoreControls } from "./controls";
import { ignored } from "./ignored";
import type { Diagnostics } from "./type";
import { uncertainWord } from "./uncertainWord";
import { unresolvedCall } from "./unresolvedCall";

export type { ResolutionContext } from "./commandResolution";

export type CallScope = {
	readonly file: ZshFileHydration;
	readonly offset: number;
};

type CallAnalysisOptions = {
	readonly scopes?: readonly CallScope[];
	readonly mapRange?: (range: SourceRange) => SourceRange;
	readonly ignores?: IgnoreControls;
};

export type CallAnalysis = {
	readonly diagnostics: readonly Diagnostics[];
	readonly targets: ReadonlyMap<SimpleCommandNode, FunctionDefinitionNode>;
};

type AnalyzeCallsInput = {
	readonly snapshot: FunctionSnapshot;
	readonly file: ZshFileHydration;
	readonly commands: readonly SimpleCommandNode[];
	readonly context: ResolutionContext;
	readonly options?: CallAnalysisOptions;
};

/** 解決済みの関数参照をコード引数の解析でも再利用し、報告する位置だけを変換する。 */
export function analyzeCalls({
	snapshot,
	file,
	commands,
	context,
	options = {},
}: AnalyzeCallsInput): CallAnalysis {
	const resolve = callResolver({
		snapshot,
		file,
		scopes: options.scopes ?? [],
	});
	const mapRange = options.mapRange ?? ((range) => range);
	const incomplete =
		file.diagnostics.lexerDiagnostics.length > 0 ||
		file.diagnostics.parserDiagnostics.length > 0;

	const initial = {
		diagnostics: collectArray<Diagnostics>(),
		targets: makeMap<SimpleCommandNode, FunctionDefinitionNode>(),
	};
	const analysis = { resolve, context, options, mapRange, incomplete };
	const result = commands.reduce<CallAnalysis>(
		(previous, command) => analyzeCommand({ previous, command, analysis }),
		initial,
	);

	return { diagnostics: result.diagnostics, targets: new Map(result.targets) };
}

type AnalysisContext = {
	readonly resolve: ReturnType<typeof callResolver>;
	readonly context: ResolutionContext;
	readonly options: CallAnalysisOptions;
	readonly mapRange: (range: SourceRange) => SourceRange;
	readonly incomplete: boolean;
};

export type CommandInput = {
	readonly previous: CallAnalysis;
	readonly command: SimpleCommandNode;
	readonly analysis: AnalysisContext;
};

function analyzeCommand({
	previous,
	command,
	analysis,
}: CommandInput): CallAnalysis {
	const { context, resolve } = analysis;
	const word = command.invocation.commandName?.word;
	const name = word && literalWord(word);

	if (
		!word ||
		!name ||
		(!word.quoting.quoted && word.raw.startsWith("=")) ||
		uncertainWord(word, context)
	) {
		return previous;
	}

	if (isInspection(command) || isAliasReference({ name, word, context })) {
		return previous;
	}

	const target = functionCommand(command)
		? resolve(name, word.range.start.offset)
		: null;

	if (target) {
		return resolvedCall({
			previous,
			command,
			analysis,
			target,
			line: word.range.start.line,
		});
	}

	return unresolvedCall({
		previous,
		command,
		analysis,
		name,
		range: word.range,
	});
}

function isInspection(command: Pick<SimpleCommandNode, "prefix">) {
	return command.prefix.precommandModifiers.some(
		(modifier) =>
			modifier.type === "command" &&
			modifier.options.some(
				(option) => option.name.includes("v") || option.name.includes("V"),
			),
	);
}

function resolvedCall({
	previous,
	command,
	analysis,
	target,
	line,
}: CommandInput & {
	readonly target: FunctionDefinitionNode;
	readonly line: number;
}): CallAnalysis {
	const { context, options, incomplete, mapRange } = analysis;

	const diagnostics = incomplete
		? previous.diagnostics
		: previous.diagnostics.concat(
				argumentDiagnostics({
					command,
					definition: target,
					context,
					mapRange,
				}).filter(
					(diagnostic) =>
						!options.ignores ||
						!ignored({
							controls: options.ignores,
							line: line,
							code: diagnostic.code,
						}),
				),
			);

	return {
		diagnostics,
		targets: setEntry({
			map: previous.targets,
			key: command,
			value: target,
		}),
	};
}

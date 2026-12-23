import { DiagnosticSeverity } from "vscode-languageserver/node";
import type { FunctionSnapshot } from "../refreshFunctions/main";
import { literalWord } from "../refreshFunctions/word";
import { functionCommand } from "../resolution/functionCommand";
import { protocolRange } from "../resolution/protocolRange";
import { resolveFunction } from "../resolution/resolveFunction";
import { appendItems } from "../util/appendItems";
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
import { isAliasReference, type ResolutionContext } from "./commandResolution";
import type { IgnoreControls } from "./controls";
import { ignored } from "./ignored";
import { isKnownCommand } from "./isKnownCommand";
import { localDefinitions } from "./localDefinitions";
import type { Diagnostics } from "./type";
import { uncertainWord } from "./uncertainWord";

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

type CallAnalysis = {
	readonly diagnostics: readonly Diagnostics[];
	readonly targets: ReadonlyMap<SimpleCommandNode, FunctionDefinitionNode>;
};

/** 既存の前方参照の動作を保ちながら、直前にある最も近い定義を優先する。 */
function localDefinition({
	definitions,
	name,
	offset,
}: {
	readonly definitions: ReadonlyMap<string, readonly FunctionDefinitionNode[]>;
	readonly name: string;
	readonly offset: number;
}) {
	const candidates = definitions.get(name) ?? [];

	return (
		candidates.findLast(
			(definition) => definition.range.start.offset <= offset,
		) ?? candidates[0]
	);
}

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

function callResolver({
	snapshot,
	file,
	scopes: parents,
}: {
	readonly snapshot: FunctionSnapshot;
	readonly file: ZshFileHydration;
	readonly scopes: readonly CallScope[];
}) {
	const local = localDefinitions(snapshot, file);
	const scopes = parents.map((scope) => ({
		...scope,
		definitions: localDefinitions(snapshot, scope.file),
	}));
	const origin = scopes.at(-1);

	return (name: string, offset: number) => {
		const inherited = scopes
			.map((scope) =>
				localDefinition({
					definitions: scope.definitions,
					name,
					offset: scope.offset,
				}),
			)
			.find((target) => target !== undefined);

		return (
			localDefinition({
				definitions: local,
				name,
				offset: offset,
			}) ??
			inherited ??
			resolveFunction({
				snapshot,
				name,
				cursor: {
					file: origin?.file ?? file,
					position: { offset: origin?.offset ?? offset },
				},
			})?.definition
		);
	};
}

type AnalysisContext = {
	readonly resolve: ReturnType<typeof callResolver>;
	readonly context: ResolutionContext;
	readonly options: CallAnalysisOptions;
	readonly mapRange: (range: SourceRange) => SourceRange;
	readonly incomplete: boolean;
};

type CommandInput = {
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

function unresolvedCall({
	previous,
	command,
	analysis,
	name,
	range,
}: CommandInput & {
	readonly name: string;
	readonly range: SourceRange;
}): CallAnalysis {
	const { context, options, mapRange } = analysis;

	if (context.autoloads.has(name) && functionCommand(command)) {
		return previous;
	}

	const unknown =
		isKnownCommand({ name, command, context }) === false &&
		(!options.ignores ||
			!ignored({
				controls: options.ignores,
				line: range.start.line,
				code: "undefined-command",
			}));

	return unknown
		? {
				targets: previous.targets,
				diagnostics: appendItems(previous.diagnostics, {
					severity: DiagnosticSeverity.Error,
					code: "undefined-command",
					range: protocolRange(mapRange(range)),
					source: "z-ls",
					message:
						name + " is not defined in the project or shell environment.",
				}),
			}
		: previous;
}

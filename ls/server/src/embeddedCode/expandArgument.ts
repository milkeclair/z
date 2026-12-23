import { DiagnosticSeverity } from "vscode-languageserver/node";
import type { IgnoreControls } from "../diagnostics/controls";
import { collectFileFacts } from "../diagnostics/facts";
import { ignored } from "../diagnostics/ignored";
import { protocolRange } from "../resolution/protocolRange";
import { appendItems } from "../util/appendItems";
import type { ZshFileHydration } from "../zshHydrator";
import { hydrateFile } from "../zshHydrator/fileHydration";
import type { CodeArgument } from "./arguments";
import { codeRange } from "./codeRange";
import { embeddedSyntax } from "./embeddedSyntax";
import type { AnalysisProgress, CodeProgram, Pending } from "./index";
import { inheritedContext } from "./inheritedContext";
import { programTargets } from "./programTargets";
import { type CodeSourceMap, createSourceMap } from "./sourceMap";
import { textLineStarts } from "./textLineStarts";

export type ExpansionContext = {
	readonly parentScope: {
		readonly root: ZshFileHydration;
		readonly current: Pending;
		readonly ignores: IgnoreControls | undefined;
	};
	readonly maxDepth: number;
	readonly complete: boolean;
	readonly sourceMap: CodeSourceMap | undefined;
};

export function expandArgument({
	progress,
	argument,
	context,
}: {
	readonly progress: AnalysisProgress;
	readonly argument: CodeArgument;
	readonly context: ExpansionContext;
}): AnalysisProgress {
	const {
		parentScope: { current, root },
		maxDepth,
		complete,
		sourceMap,
	} = context;

	if (argument.kind === "limit" || current.depth >= maxDepth) {
		return reportLimit({ progress, argument, context });
	}

	const { child, program } = childProgram({
		argument,
		sourceMap,
		root,
		current,
		complete,
	});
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

type ChildInput = {
	readonly argument: Extract<CodeArgument, { kind: "code" }>;
	readonly sourceMap: CodeSourceMap | undefined;
	readonly root: ZshFileHydration;
	readonly current: Pending;
	readonly complete: boolean;
};

function childProgram({
	argument,
	sourceMap,
	root,
	current,
	complete,
}: ChildInput) {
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

	return { child, program };
}

function reportLimit({
	progress,
	argument,
	context,
}: {
	readonly progress: AnalysisProgress;
	readonly argument: CodeArgument;
	readonly context: ExpansionContext;
}): AnalysisProgress {
	const {
		sourceMap,
		complete,
		parentScope: { ignores },
	} = context;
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

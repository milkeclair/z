import { DiagnosticSeverity } from "vscode-languageserver/node";
import { again } from "../util/again";
import { appendItems } from "../util/appendItems";
import { collectArray } from "../util/collectArray";
import { done } from "../util/done";
import { loop } from "../util/loop";
import type { ZshFileHydration } from "../zshHydrator";
import type { Diagnostics } from "./type";

function whitespaceMessage(line: string, lineIndex: number) {
	if (line.trim()) {
		return null;
	}

	if (lineIndex === 0) {
		return "File starts with an empty line.";
	}

	return line.length > 0 ? "Line contains only whitespace characters." : null;
}

export function formatDiagnostics(
	file: Pick<ZshFileHydration, "syntax">,
): readonly Diagnostics[] {
	const text = file.syntax.tokens.map((token) => token.value).join("");

	if (!text) {
		return [];
	}

	const scanned = scanLines(text, file);

	if (text.endsWith("\n")) {
		return scanned.diagnostics;
	}

	const position = {
		line: file.syntax.ast.source.eof.range.start.line,
		character: file.syntax.ast.source.eof.range.start.character,
	};

	return appendItems(scanned.diagnostics, {
		severity: DiagnosticSeverity.Warning,
		code: "final-newline",
		range: { start: position, end: position },
		message: "File does not end with a newline.",
		source: "z-ls",
	});
}

function scanLines(text: string, file: Pick<ZshFileHydration, "syntax">) {
	const scanned = text.split("\n").reduce(
		(progress, physical, lineIndex) => {
			const line = physical.endsWith("\r") ? physical.slice(0, -1) : physical;
			const tokenIndex = loop(progress.tokenIndex, (index) =>
				index + 1 < file.syntax.tokens.length &&
				file.syntax.tokens[index].range.end.offset <= progress.offset
					? again(index + 1)
					: done(index),
			);
			const token = file.syntax.tokens[tokenIndex];
			const syntaxSpace =
				token?.kind === "whitespace" ||
				token?.kind === "newline" ||
				token?.kind === "eof";
			const message = whitespaceMessage(line, lineIndex);

			const diagnostics =
				message && syntaxSpace
					? appendItems(progress.diagnostics, {
							severity: DiagnosticSeverity.Warning,
							code: "empty-line",
							range: {
								start: { line: lineIndex, character: 0 },
								end: { line: lineIndex, character: line.length },
							},
							message,
							source: "z-ls",
						})
					: progress.diagnostics;

			return {
				offset: progress.offset + physical.length + 1,
				tokenIndex,
				diagnostics,
			};
		},
		{ offset: 0, tokenIndex: 0, diagnostics: collectArray<Diagnostics>() },
	);

	return scanned;
}

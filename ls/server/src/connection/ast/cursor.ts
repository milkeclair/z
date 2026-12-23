import type { TextDocument } from "vscode-languageserver-textdocument";
import type { CodeProgram } from "../../embeddedCode";
import { codeOffset } from "../../embeddedCode/codeOffset";
import type { FunctionSnapshot } from "../../refreshFunctions/main";
import type { FunctionTargets } from "../../refreshFunctions/target";
import { again } from "../../util/again";
import { done } from "../../util/done";
import { loop } from "../../util/loop";
import { lowerBound } from "../../util/search";
import type { ZshFileHydration } from "../../zshHydrator";
import type { AstNode } from "../../zshParser/ast";
import { locate } from "../../zshParser/ast/traversal/query";
import type { Token } from "../../zshParser/lexer";

export type Cursor = {
	readonly file: ZshFileHydration;
	readonly position: {
		readonly offset: number;
		readonly path: readonly AstNode[];
		readonly token: Token | null;
	};
	readonly program?: CodeProgram;
	readonly targets?: FunctionTargets;
};

type TokenSelection = {
	readonly selected: number;
	readonly token: Token | null;
};

function previousSyntaxToken({
	file,
	content,
	offset,
}: {
	readonly file: Pick<ZshFileHydration, "syntax">;
	readonly content: string;
	readonly offset: number;
}): TokenSelection {
	const selected = loop(Math.max(0, offset - 1), (index) =>
		index > 0 &&
		(content[index] === " " ||
			content[index] === "\t" ||
			content[index] === "\r")
			? again(index - 1)
			: done(index),
	);

	return loop<TokenSelection, TokenSelection>(
		{ selected, token: tokenAtOffset(file.syntax.tokens, selected) },
		(current) => {
			const token = current.token;

			if (
				!token ||
				(token.kind !== "whitespace" && token.kind !== "continuation")
			) {
				return done(current);
			}

			if (token.range.start.offset === 0) {
				return done({ ...current, token: null });
			}

			const selected = token.range.start.offset - 1;

			return again({
				selected,
				token: tokenAtOffset(file.syntax.tokens, selected),
			});
		},
	);
}

export function cursorAt({
	snapshot,
	document,
	inputOffset,
	programs = [],
}: {
	readonly snapshot: Pick<FunctionSnapshot, "documents">;
	readonly document: TextDocument;
	readonly inputOffset: number;
	readonly programs?: readonly CodeProgram[];
}): Cursor | null {
	const cached = snapshot.documents.get(document.uri);

	if (
		!cached ||
		cached.version !== document.version ||
		cached.content !== document.getText()
	) {
		return null;
	}

	const scoped = embeddedPosition({ programs, cached, inputOffset });
	const { program, offset } = scoped;
	const file = program?.scope.file ?? cached.file;
	const content = program?.sourceText.content ?? cached.content;
	const direct = locate(file.index.query, offset);

	if (direct?.kind === "comment") {
		return null;
	}

	const chosen = syntaxSelection({ file, offset, direct, content });

	if (
		chosen.token?.kind === "comment" ||
		chosen.token?.kind === "hereDocBody" ||
		chosen.token?.kind === "hereDocEnd"
	) {
		return null;
	}

	const location =
		chosen.selected === offset
			? direct
			: locate(file.index.query, chosen.selected);

	if (location?.kind === "comment") {
		return null;
	}

	const path = location?.kind === "syntax" ? location.path : [];

	if (
		path.some(
			(node) => node.kind === "opaqueCommand" || node.kind === "hereDocument",
		)
	) {
		return null;
	}

	return {
		file,
		position: { offset, path, token: chosen.token },
		...(program ? { program } : {}),
		...(cached.targets ? { targets: cached.targets } : {}),
	};
}

function tokenAtOffset(tokens: readonly Token[], offset: number): Token | null {
	const index = lowerBound(
		tokens.length,
		(index) => tokens[index].range.end.offset <= offset,
	);
	const token = tokens[index];

	return token && offset >= token.range.start.offset ? token : null;
}

function embeddedPosition({
	programs,
	cached,
	inputOffset,
}: {
	readonly programs: readonly CodeProgram[];
	readonly cached: { readonly file: ZshFileHydration };
	readonly inputOffset: number;
}) {
	const scoped = programs.reduce<{
		readonly program: CodeProgram | undefined;
		readonly offset: number;
	}>(
		(previous, candidate) => {
			if (
				candidate.scope.root !== cached.file ||
				(previous.program &&
					candidate.nesting.depth <= previous.program.nesting.depth)
			) {
				return previous;
			}

			const mapped = codeOffset(candidate.mapping.source, inputOffset);

			return mapped === null
				? previous
				: { program: candidate, offset: mapped };
		},
		{ program: undefined, offset: inputOffset },
	);

	return scoped;
}

function syntaxSelection({
	file,
	offset,
	direct,
	content,
}: {
	readonly file: ZshFileHydration;
	readonly offset: number;
	readonly direct: ReturnType<typeof locate>;
	readonly content: string;
}) {
	const token = tokenAtOffset(file.syntax.tokens, offset);
	const previous =
		token?.kind !== "word" ||
		offset >= token.range.end.offset ||
		(direct?.kind === "syntax" &&
			(direct.node.kind === "commandSubstitution" ||
				direct.node.kind === "processSubstitution"));
	const chosen = previous
		? previousSyntaxToken({ file, content, offset })
		: { selected: offset, token };

	return chosen;
}

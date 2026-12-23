import { horizontalWhitespaceEnd } from "../util/horizontalWhitespaceEnd";
import type { CommentNode } from "../zshParser/ast";
import type { SourceRange } from "../zshParser/lexer";

export type DirectiveArgument = {
	readonly kind: "directiveArgument";
	readonly range: SourceRange;
	readonly raw: string;
	readonly value: string;
};

export type Directive = {
	readonly kind: "directive";
	readonly range: SourceRange;
	readonly raw: string;
	readonly action: {
		readonly namespace: string;
		readonly command: string | null;
		readonly arguments: readonly DirectiveArgument[];
	};
};

export type ControlComment = {
	readonly kind: "controlComment";
	readonly directives: readonly Directive[];
};

export type HydrationOptions = {
	readonly directiveNamespaces?: readonly string[];
};

export function commentPayload(comment: CommentNode): {
	readonly text: string;
	readonly start: number;
} {
	const start = horizontalWhitespaceEnd(
		comment.text,
		comment.text.startsWith("#") ? 1 : 0,
	);

	return { text: comment.text.slice(start), start };
}

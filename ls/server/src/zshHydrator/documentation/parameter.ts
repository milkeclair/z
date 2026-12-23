import { horizontalWhitespaceEnd } from "../../util/horizontalWhitespaceEnd";
import { textWhileEnd } from "../../util/text";
import type { CommentNode } from "../../zshParser/ast";
import { rangeWithinText } from "../../zshParser/parser/rangeWithinText";
import { commentPayload } from "../directive";
import { parseCodeType } from "./parameterType";
import type { ParameterDoc } from "./types";

function isDigit(char: string): boolean {
	return char >= "0" && char <= "9";
}

function isNameStart(char: string): boolean {
	return (
		char === "_" || (char >= "a" && char <= "z") || (char >= "A" && char <= "Z")
	);
}

function parameterMarkerEnd(text: string, first: string): number | null {
	if (isDigit(first)) {
		return textWhileEnd({ text, start: 1, predicate: isDigit });
	}

	if (first === "@" || first === "*") {
		return 2;
	}

	return isNameStart(first)
		? textWhileEnd({
				text,
				start: 2,
				predicate: (char) => isNameStart(char) || isDigit(char),
			})
		: null;
}

export function parseParameter(comment: CommentNode): ParameterDoc | null {
	const payload = commentPayload(comment);
	const text = payload.text;

	if (!text.startsWith("$")) {
		return null;
	}

	const first = text[1] ?? "";
	const markerEnd = parameterMarkerEnd(text, first);

	if (markerEnd === null) {
		return null;
	}

	const { cursor, annotation, optional, name } = parameterSyntax(
		text,
		markerEnd,
	);

	if (text[cursor] !== ":") {
		return null;
	}

	const base = parameterBase({
		comment,
		payload,
		markerEnd,
		syntax: { cursor, annotation, optional, name },
	});

	if (isDigit(first)) {
		const position = Number(name);

		if (!Number.isSafeInteger(position) || position < 1) {
			return null;
		}

		return { ...base, kind: "positionalParameterDoc", position };
	}

	if (first === "@" || first === "*") {
		return { ...base, kind: "restParameterDoc", parameter: first };
	}

	return { ...base, kind: "namedParameterDoc", name };
}

function parameterSyntax(text: string, markerEnd: number) {
	const name = text.slice(1, markerEnd);
	const optional = text[markerEnd] === "?";
	const beforeType = horizontalWhitespaceEnd(
		text,
		markerEnd + (optional ? 1 : 0),
	);
	const annotation =
		text[beforeType] === "[" ? parseCodeType(text, beforeType) : null;
	const cursor = annotation
		? horizontalWhitespaceEnd(text, annotation.end)
		: beforeType;

	return { cursor, annotation, optional, name };
}

function parameterBase({
	comment,
	payload,
	markerEnd,
	syntax,
}: {
	readonly comment: CommentNode;
	readonly payload: ReturnType<typeof commentPayload>;
	readonly markerEnd: number;
	readonly syntax: ReturnType<typeof parameterSyntax>;
}) {
	const { cursor, annotation, optional } = syntax;
	const text = payload.text;
	const valueType: "code" | undefined = annotation ? "code" : undefined;

	return {
		range: comment.range,
		raw: comment.text,
		annotation: {
			...(valueType
				? {
						valueType,
						...(annotation?.literalValues.length
							? { literalValues: annotation.literalValues }
							: {}),
					}
				: {}),
			optional,
			description: text.slice(cursor + 1).trim(),
			markerRange: rangeWithinText({
				range: comment.range,
				text: comment.text,
				startOffset: payload.start,
				endOffset: payload.start + markerEnd,
			}),
		},
	};
}

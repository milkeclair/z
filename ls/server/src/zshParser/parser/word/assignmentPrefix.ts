import { again, done, loop } from "../../../util/loop";
import type { AssignNode } from "../../ast";
import { isVariableName } from "./variableName";

const Equals = "=";
const PlusEquals = "+=";
const LeftBracket = "[";
const RightBracket = "]";
const LeftParen = "(";

const RightParen = ")";
const LeftBrace = "{";
const RightBrace = "}";

type AssignmentSyntax = {
	readonly operator: AssignNode["operator"];
	readonly name: { readonly start: number; readonly end: number };
	readonly subscript: {
		readonly start: number | null;
		readonly end: number | null;
	};
	readonly value: { readonly start: number; readonly end: number };
};

type AssignmentOperator = {
	readonly index: number;
	readonly operator: AssignNode["operator"];
};

export function isAssignmentPrefix(value: string): boolean {
	const syntax = readAssignmentSyntax(value);

	return syntax !== null && syntax.value.start === value.length;
}

export function readAssignmentSyntax(value: string): AssignmentSyntax | null {
	const operator = findAssignmentOperator(value);

	if (!operator) {
		return null;
	} else {
		return readAssignmentTarget({
			value,
			operator,
		});
	}
}

function readAssignmentTarget({
	value,
	operator,
}: {
	readonly value: string;
	readonly operator: AssignmentOperator;
}): AssignmentSyntax | null {
	const target = value.slice(0, operator.index);
	const subscriptOpenIndex = target.indexOf(LeftBracket);

	if (isVariableName(target)) {
		return {
			operator: operator.operator,
			name: { start: 0, end: operator.index },
			subscript: { start: null, end: null },
			value: {
				start: operator.index + operator.operator.length,
				end: value.length,
			},
		};
	} else if (subscriptOpenIndex <= 0 || !target.endsWith(RightBracket)) {
		return null;
	} else if (!isVariableName(target.slice(0, subscriptOpenIndex))) {
		return null;
	} else {
		return {
			operator: operator.operator,
			name: { start: 0, end: subscriptOpenIndex },
			subscript: {
				start: subscriptOpenIndex + LeftBracket.length,
				end: operator.index - RightBracket.length,
			},
			value: {
				start: operator.index + operator.operator.length,
				end: value.length,
			},
		};
	}
}

function findAssignmentOperator(value: string): AssignmentOperator | null {
	const initial = { index: 0, bracketDepth: 0, parenDepth: 0, braceDepth: 0 };

	return loop<typeof initial, AssignmentOperator | null>(
		initial,
		(parserState) => {
			if (parserState.index >= value.length) {
				return done(null);
			}

			const char = value[parserState.index];
			const canReadOperator =
				parserState.bracketDepth === 0 &&
				parserState.parenDepth === 0 &&
				parserState.braceDepth === 0;

			if (canReadOperator && value.startsWith(PlusEquals, parserState.index)) {
				return done({ index: parserState.index, operator: PlusEquals });
			}

			if (canReadOperator && char === Equals) {
				return done({ index: parserState.index, operator: Equals });
			}

			return again({
				index: parserState.index + 1,
				bracketDepth: nextDepth({
					depth: parserState.bracketDepth,
					char,
					open: LeftBracket,
					close: RightBracket,
				}),
				parenDepth: nextDepth({
					depth: parserState.parenDepth,
					char,
					open: LeftParen,
					close: RightParen,
				}),
				braceDepth: nextDepth({
					depth: parserState.braceDepth,
					char,
					open: LeftBrace,
					close: RightBrace,
				}),
			});
		},
	);
}

function nextDepth({
	depth,
	char,
	open,
	close,
}: {
	readonly depth: number;
	readonly char: string;
	readonly open: string;
	readonly close: string;
}): number {
	if (char === open) {
		return depth + 1;
	} else if (char === close && depth > 0) {
		return depth - 1;
	} else {
		return depth;
	}
}

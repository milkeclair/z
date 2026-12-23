import type { ListTerminatorType } from "../../ast";
import type { Token } from "../../lexer";

export function listTerminatorType(token: Token): ListTerminatorType | null {
	if (token.kind === "newline") {
		return "newline";
	} else if (token.metadata.operatorKind === "semicolon") {
		return "semicolon";
	} else if (token.metadata.operatorKind === "background") {
		return "background";
	} else if (token.metadata.operatorKind === "backgroundPipe") {
		return "backgroundPipe";
	} else if (token.metadata.operatorKind === "backgroundBang") {
		return "backgroundBang";
	} else {
		return null;
	}
}

import type { SourceRange } from "../../zshParser/lexer";

export function inside(range: SourceRange, offset: number): boolean {
	return range.start.offset <= offset && offset <= range.end.offset;
}

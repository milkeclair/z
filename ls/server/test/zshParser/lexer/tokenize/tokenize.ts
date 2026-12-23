import { Lexer, type TokenizeOptions } from "../../../../src/zshParser/lexer";
import { TestSourceFile } from "./helper";

export function tokenize(
	input: string,
	options: TokenizeOptions = { sourceFile: TestSourceFile },
) {
	return Lexer.tokenize(input, options);
}

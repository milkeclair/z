import { Lexer } from "../../../src/zshParser/lexer";
import { Parser } from "../../../src/zshParser/parser";
import { TestSourceFile } from "./testSourceFile";

export function parse(input: string) {
	const tokenized = Lexer.tokenize(input, { sourceFile: TestSourceFile });

	return Parser.parse(tokenized.tokens, {
		sourceFile: TestSourceFile,
		path: TestSourceFile,
	});
}

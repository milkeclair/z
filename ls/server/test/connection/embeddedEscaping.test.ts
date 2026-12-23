import { describe, expect, test, vi } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { zCompletion } from "../../src/connection/completion";
import { zDefinition } from "../../src/connection/definition";
import { zHover } from "../../src/connection/hover";
import { zSignatureHelp } from "../../src/connection/signatureHelp";
import { decodeLiteral } from "../../src/embeddedCode/literal";
import { literalValue } from "../../src/embeddedCode/literalValue";
import { literalWord } from "../../src/refreshFunctions/word";
import { numberRange } from "../../src/util/numberRange";
import { hydrateFile } from "../../src/zshHydrator/fileHydration";
import { findAll } from "../../src/zshParser/ast/traversal/findAll";
import { Lexer } from "../../src/zshParser/lexer";
import { createTestProject } from "./embeddedFixture";

describe("zCompletion", () => {
	describe("コード引数内を編集する場合", () => {
		test("外側の引用符へ安全に文字列を挿入する", checkEscaping);
		plainTextCases();
		test("編集中の要求で同じ埋め込みASTを再利用する", checkCache);
	});
});

function checkEscaping() {
	for (const source of [
		"run_code code='hello¦'",
		'run_code code="hello¦"',
		"run_code code=$'hello¦'",
		"run_code code='hel'lo¦",
		"run_code code=hello¦",
	]) {
		const { request, document: requestDocument } = createTestProject({
			source,
		});
		const item = zCompletion(request)?.find(
			(item) => item.label === "hello world",
		);

		if (!item?.textEdit || !("range" in item.textEdit)) {
			throw new Error("edit expected");
		}

		const edited = TextDocument.applyEdits(requestDocument, [item.textEdit]);
		const outer = hydrateFile({
			sourceFile: "x",
			file: "x",
			content: edited,
		});

		expect(outer.diagnostics.lexerDiagnostics).toEqual([]);
		const word = findAll({ root: outer.syntax.ast, kind: "simpleCommand" })[0]
			.invocation.arguments[0];
		const decoded = decodeLiteral(word);

		if (!decoded) {
			throw new Error("literal expected");
		}

		const inner = hydrateFile({
			sourceFile: "x",
			file: "x",
			content: literalValue(decoded, "code=".length).text,
		});
		const command = findAll({
			root: inner.syntax.ast,
			kind: "simpleCommand",
		})[0];

		if (!command.invocation.commandName) {
			throw new Error("command expected");
		}

		expect(literalWord(command.invocation.commandName.word)).toBe(
			"hello world",
		);
	}
}

function plainTextCases() {
	test("通常の文字列ではコード補完を行わない", () => {
		const source = "print 'gr¦'";

		const { request } = createTestProject({ source });

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("許可値の途中ではコード補完を行わない", () => {
		const source = "run_code code='no¦op'";

		const { request } = createTestProject({ source });

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("変数展開の途中ではコード補完を行わない", () => {
		const source = 'run_code code="$gr¦"';

		const { request } = createTestProject({ source });

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});
}

function checkCache() {
	const { request } = createTestProject({
		source: "run_code code='gr¦eet value'",
	});
	const spy = vi.spyOn(Lexer, "tokenize");

	for (const _attempt of numberRange({ start: 0, end: 5 })) {
		zCompletion(request);
		zHover(request);
		zDefinition(request);
		zSignatureHelp(request);
	}

	expect(spy).not.toHaveBeenCalled();
}

import { describe, expect, test } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { commandInsertion } from "../../src/connection/ast/word";
import { zCompletion } from "../../src/connection/completion";
import { zCompletionResolve } from "../../src/connection/completionResolve";
import { zDefinition } from "../../src/connection/definition";
import { decodeLiteral } from "../../src/embeddedCode/literal";
import { literalValue } from "../../src/embeddedCode/literalValue";
import { literalWord } from "../../src/refreshFunctions/word";
import { numberRange } from "../../src/util/numberRange";
import { hydrateFile } from "../../src/zshHydrator/fileHydration";
import { findAll } from "../../src/zshParser/ast/traversal/findAll";
import { createTestProject } from "./embeddedFixture";

describe("zCompletion", () => {
	describe("内側と外側のコードを保持する場合", () => {
		test(
			"workspace外の文書にある定義を、そのコード内だけで解決する",
			checkWorkspace,
		);
		test(
			"複数段の引用でも特殊文字を実行可能な展開へ変えず挿入する",
			checkLayered,
		);
		test(
			"物理的に複数行になる補完編集やカーソルを含まない範囲を返さない",
			checkMultiline,
		);
	});
});

function checkWorkspace() {
	const { request, document: requestDocument } = createTestProject({
		source: "outside_only() { : }; run_code code='out¦side_only'",
		outside: true,
	});

	expect(request.snapshot.targets.has("outside_only")).toBe(false);
	const item = zCompletion(request)?.find(
		(item) => item.label === "outside_only",
	);

	expect(item).toBeDefined();
	const definition = zDefinition(request);

	expect(definition?.uri).toBe(requestDocument.uri);

	if (!item) {
		throw new Error("outside completion required");
	}

	expect(
		zCompletionResolve({
			result: item,
			snapshot: request.snapshot,
			programs: request.programs,
		}).documentation,
	).toBeDefined();
}

function checkLayered() {
	const names = [
		"a'b",
		'a"b',
		"a\\b",
		"$value",
		"$(never-run)",
		"`" + "never-run" + "`",
	];

	for (const name of names) {
		const extra = ["function " + commandInsertion(name) + " { : }\n"];
		const { request, document: requestDocument } = createTestProject({
			source: "run_code code=\"run_code code='¦'\"",
			outside: false,
			extraDefinitions: extra,
		});
		const item = zCompletion(request)?.find((item) => item.label === name);

		if (!item?.textEdit || !("range" in item.textEdit)) {
			throw new Error("edit expected: " + name);
		}

		const initial = TextDocument.applyEdits(requestDocument, [item.textEdit]);
		const text = numberRange({ start: 0, end: 2 }).reduce((previous) => {
			const file = hydrateFile({
				sourceFile: "x",
				file: "x",
				content: previous,
			});

			expect(file.diagnostics.lexerDiagnostics).toEqual([]);
			const argument = findAll({
				root: file.syntax.ast,
				kind: "simpleCommand",
			})[0].invocation.arguments[0];
			const decoded = decodeLiteral(argument);

			if (!decoded) {
				throw new Error("outer expansion introduced: " + name);
			}

			return literalValue(decoded, "code=".length).text;
		}, initial);
		const file = hydrateFile({
			sourceFile: "x",
			file: "x",
			content: text,
		});
		const word = findAll({ root: file.syntax.ast, kind: "simpleCommand" })[0]
			.invocation.commandName?.word;

		if (!word) {
			throw new Error("command expected");
		}

		expect(literalWord(word)).toBe(name);
	}
}

function checkMultiline() {
	const { request } = createTestProject({
		source: 'run_code code="gr' + "\\" + '\nee¦t"',
	});

	const completion = zCompletion(request);

	expect(completion).toEqual([]);
	const { request: request2 } = createTestProject({
		source: "run_code code='gr''¦'",
	});

	const completion2 = zCompletion(request2);

	expect(completion2).toEqual([]);
}

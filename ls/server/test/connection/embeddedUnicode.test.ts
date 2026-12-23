import { describe, expect, test } from "vitest";
import { zCompletion } from "../../src/connection/completion";
import { zCompletionResolve } from "../../src/connection/completionResolve";
import { zDefinition } from "../../src/connection/definition";
import { zHover } from "../../src/connection/hover";
import { zSignatureHelp } from "../../src/connection/signatureHelp";
import { createTestProject } from "./embeddedFixture";

describe("zCompletion", () => {
	describe("コード引数内を編集する場合", () => {
		unicodeCases();
		insertQuoteCases();
		test(
			"内側の定義を補完・解決し、元の文字列位置へ定義ジャンプする",
			checkLocalDefinition,
		);
	});
});

function unicodeCases() {
	test("日本語と絵文字を含む複数行のコード内を補完する", () => {
		const source = "print 日本😀; run_code code='print value\ngr¦'";

		const { request, document: requestDocument } = createTestProject({
			source,
		});
		const item = zCompletion(request)?.find((item) => item.label === "greet");

		expect(item).toMatchObject({ textEdit: { newText: "greet" } });

		if (!item?.textEdit || !("range" in item.textEdit)) {
			throw new Error("edit expected");
		}

		const start = requestDocument.offsetAt(item.textEdit.range.start);
		const end = requestDocument.offsetAt(item.textEdit.range.end);

		expect(requestDocument.getText().slice(start, end)).toBe("gr");
		expect(
			zCompletionResolve({
				result: item,
				snapshot: request.snapshot,
				programs: request.programs,
			}).documentation,
		).toMatchObject({
			value: expect.stringContaining("Greeting"),
		});
	});

	test("空のコード文字列から候補を返す", () => {
		const source = "run_code code='¦'";

		const { request } = createTestProject({ source });

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});
}

function insertQuoteCases() {
	test("引用符を入力した直後から候補を返す", () => {
		const source = "run_code code='¦";

		const { request } = createTestProject({ source });

		const completion = zCompletion(request);

		expect(completion?.map((item) => item.label)).toContain("greet");
	});

	test("コード内のhover・署名・定義を通常の関数へ接続する", () => {
		const { request, definitionUri: requestDefinitionUri } = createTestProject({
			source: "run_code code='gr¦eet value'",
		});

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("Greeting") },
		});
		const definition = zDefinition(request);

		expect(definition?.uri).toBe(requestDefinitionUri);
		const { request: request2 } = createTestProject({
			source: "run_code code='greet ¦'",
		});

		const signature = zSignatureHelp(request2);

		expect(signature).toMatchObject({
			signatures: [{ label: "greet $1" }],
			activeParameter: 0,
		});
	});
}

function checkLocalDefinition() {
	const source = "run_code code='inner() { : }; in¦ner'";
	const { request, document: requestDocument } = createTestProject({ source });

	const completion = zCompletion(request);

	expect(completion?.map((item) => item.label)).toContain("inner");
	const definition = zDefinition(request);

	expect(definition).toMatchObject({
		uri: requestDocument.uri,
		range: { start: { line: 0, character: source.indexOf("inner") } },
	});
	const { request: request2 } = createTestProject({
		source: source.replace("in¦ner", "inner") + "\nin¦ner",
	});

	const definition2 = zDefinition(request2);

	expect(definition2).toBeNull();
}

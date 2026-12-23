import { describe, expect, test } from "vitest";
import { zCompletion } from "../../src/connection/completion";
import { zCompletionResolve } from "../../src/connection/completionResolve";
import { createTestProject } from "./embeddedFixture";

describe("zCompletion", () => {
	describe("コード引数内を編集する場合", () => {
		test("単引用のコード内を元文書へ補完する", checkSingleQuote);
		test("二重引用のコード内を元文書へ補完する", checkDoubleQuote);
		test("ANSI引用のコード内を元文書へ補完する", checkAnsiQuote);
		test("閉じていない単引用のコード内を補完する", checkOpenSingle);
	});
});

function checkSingleQuote() {
	const source = "run_code code='gr¦'";

	const { request, document: requestDocument } = createTestProject({ source });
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
}

function checkDoubleQuote() {
	const source = 'run_code code="gr¦"';

	const { request, document: requestDocument } = createTestProject({ source });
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
}

function checkAnsiQuote() {
	const source = "run_code code=$'gr¦'";

	const { request, document: requestDocument } = createTestProject({ source });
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
}

function checkOpenSingle() {
	const source = "run_code code='gr¦";

	const { request, document: requestDocument } = createTestProject({ source });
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
}

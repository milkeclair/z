import { describe, expect, test } from "vitest";
import { zCompletion } from "../../src/connection/completion";
import { zCompletionResolve } from "../../src/connection/completionResolve";
import { createTestProject } from "./embeddedFixture";

describe("zCompletion", () => {
	describe("コード引数内を編集する場合", () => {
		test("閉じていない二重引用のコード内を補完する", checkOpenDouble);
		test("閉じていないANSI引用のコード内を補完する", checkOpenAnsi);
		test("引数全体を引用したコード内を補完する", checkQuotedArgument);
		test("入れ子のコード引数内を補完する", checkNested);
	});
});

function checkOpenDouble() {
	const source = 'run_code code="gr¦';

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

function checkOpenAnsi() {
	const source = "run_code code=$'gr¦";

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

function checkQuotedArgument() {
	const source = "run_code 'code=gr¦'";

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

function checkNested() {
	const source = "run_code code=\"run_code code='gr¦'\"";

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

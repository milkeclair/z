import { describe, expect, test } from "vitest";
import { zCompletion } from "../../src/connection/completion";
import { createTestProject } from "./provider";

describe("zCompletion", () => {
	describe("カーソル位置から補完する場合", () => {
		assignmentCases();
		arithmeticCases();
		modifierCases();
	});
});

function assignmentCases() {
	test("代入の値では関数候補を出さない", () => {
		const source = "value=gr¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("forの列挙値では関数候補を出さない", () => {
		const source = "for x in gr¦; do :; done";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("caseのパターンでは関数候補を出さない", () => {
		const source = "case x in gr¦) :;; esac";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("条件式では関数候補を出さない", () => {
		const source = "[[ gr¦ ]]";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});
}

function arithmeticCases() {
	test("算術式では関数候補を出さない", () => {
		const source = "(( gr¦ ))";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("forのdoの位置では関数候補を出さない", () => {
		const source = "for x in y\n ¦do :; done";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("caseのパターン開始位置では関数候補を出さない", () => {
		const source = "case x in\n ¦x) :;; esac";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("builtin指定では関数候補を出さない", () => {
		const source = "builtin gr¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});
}

function modifierCases() {
	test("command指定では関数候補を出さない", () => {
		const source = "command gr¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("ヒアドキュメント本文では関数候補を出さない", () => {
		const source = "print <<END\ngr¦\nEND";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("変数参照では関数候補を出さない", () => {
		const source = "$gr¦";

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});

	test("コマンド置換の引数では関数候補を出さない", () => {
		const source = 'print "x$(print gr¦)"';

		const { request } = createTestProject(source);

		const completion = zCompletion(request);

		expect(completion).toEqual([]);
	});
}

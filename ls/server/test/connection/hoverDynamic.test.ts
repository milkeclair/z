import { describe, expect, test } from "vitest";
import { zHover } from "../../src/connection/hover";
import { createTestProject } from "./provider";

describe("zHover", () => {
	describe("引数の説明を表示する場合", () => {
		dynamicCases();
		positionalCases();
		aliasCases();
	});
});

function dynamicCases() {
	test("動的な値を持つ名前付き引数の説明を返す", () => {
		const source = 'greet "two=$val¦ue"';

		const { request } = createTestProject(source);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("option two") },
		});
	});

	test("単引用された名前付き引数の説明を返す", () => {
		const source = "greet 'two=val¦ue'";

		const { request } = createTestProject(source);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("option two") },
		});
	});

	test("前の名前付き引数を数えず説明を選ぶ", () => {
		const source = 'greet "one=value" "two=val¦ue"';

		const { request } = createTestProject(source);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("option two") },
		});
	});
}

function positionalCases() {
	test("直接の位置パラメータへ説明を返す", () => {
		const body = 'print "$¦1"';

		const { request } = createTestProject(
			"# $1: local first\nowner() { " + body + " }\n",
		);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("local first") },
		});
	});

	test("ローカル変数の別名へ説明を返す", () => {
		const body = 'local value="$1"; print "$val¦ue"';

		const { request } = createTestProject(
			"# $1: local first\nowner() { " + body + " }\n",
		);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("local first") },
		});
	});

	test("波括弧から初期化した別名へ説明を返す", () => {
		const body = `local value=\${1}; print "$val¦ue"`;

		const { request } = createTestProject(
			"# $1: local first\nowner() { " + body + " }\n",
		);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("local first") },
		});
	});
}

function aliasCases() {
	test("別名の波括弧参照へ説明を返す", () => {
		const body = `local value=$1; print "\${val¦ue}"`;

		const { request } = createTestProject(
			"# $1: local first\nowner() { " + body + " }\n",
		);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("local first") },
		});
	});

	test("再代入された別名へ引数説明を引き継がない", () => {
		const body = 'local value=$1; value=literal; print "$val¦ue"';

		const { request } = createTestProject(
			"# $1: local first\nowner() { " + body + " }\n",
		);

		const hover = zHover(request);

		expect(hover).toBeNull();
	});

	test("別の分岐の代入を別名として扱わない", () => {
		const body = 'if true; then local value=$1; fi; print "$val¦ue"';

		const { request } = createTestProject(
			"# $1: local first\nowner() { " + body + " }\n",
		);

		const hover = zHover(request);

		expect(hover).toBeNull();
	});
}

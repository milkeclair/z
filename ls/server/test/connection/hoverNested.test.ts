import { describe, expect, test } from "vitest";
import { zCompletion } from "../../src/connection/completion";
import { zCompletionResolve } from "../../src/connection/completionResolve";
import { zHover } from "../../src/connection/hover";
import { zSignatureHelp } from "../../src/connection/signatureHelp";
import { createTestProject } from "./provider";

const codeDefinition =
	"# $behavior? [code | 'call_original']: commands to execute\nrun_code() { : }\n";

describe("zHover", () => {
	describe("引数の説明を表示する場合", () => {
		nestedCases();
	});
	describe("型アノテーションを表示する場合", () => {
		test("関数hoverと補完説明へ型と許可値を残す", checkFunctionDoc);
		parameterDocCases();
	});
});

function nestedCases() {
	test("入れ子の関数の代入を別名として扱わない", () => {
		const body = 'nested() { local value=$1 }; print "$val¦ue"';

		const { request } = createTestProject(
			"# $1: local first\nowner() { " + body + " }\n",
		);

		const hover = zHover(request);

		expect(hover).toBeNull();
	});

	test("パラメータに接尾辞がある代入を別名として扱わない", () => {
		const body = 'local value=$1suffix; print "$val¦ue"';

		const { request } = createTestProject(
			"# $1: local first\nowner() { " + body + " }\n",
		);

		const hover = zHover(request);

		expect(hover).toBeNull();
	});

	test("named hashとz.arg.namedの直後のREPLY aliasを扱う", () => {
		for (const body of [
			'local value=$args[option]; print "$val¦ue"',
			'z.arg.named option "$@" && local value=$REPLY; print "$val¦ue"',
		]) {
			const { request } = createTestProject(
				"# $option: option docs\nowner() { " + body + " }\n",
			);

			const hover = zHover(request);

			expect(hover).toMatchObject({
				contents: { value: expect.stringContaining("option docs") },
			});
		}
	});
}

function checkFunctionDoc() {
	const { request } = createTestProject("run_c¦ode", codeDefinition);

	const hover = zHover(request);

	expect(hover).toMatchObject({
		contents: {
			value: expect.stringContaining("$behavior? [code | 'call_original']:"),
		},
	});
	const item = zCompletion(request)?.[0];

	if (!item) {
		throw new Error("completion required");
	}

	expect(
		zCompletionResolve({ result: item, snapshot: request.snapshot })
			.documentation,
	).toMatchObject({
		value: expect.stringContaining("$behavior? [code | 'call_original']:"),
	});
}

function parameterDocCases() {
	test("引数hoverと署名にも同じ型と許可値を表示する", () => {
		const { request } = createTestProject(
			"run_code behavior=call_ori¦ginal",
			codeDefinition,
		);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: {
				value: expect.stringContaining("[code | 'call_original']"),
			},
		});
		const signature = zSignatureHelp(request);

		expect(signature).toMatchObject({
			signatures: [
				{
					label: "run_code [behavior= [code | 'call_original']]",
					parameters: [{ label: "behavior= [code | 'call_original']" }],
				},
			],
		});
	});

	test("位置引数と可変長引数のcode型も表示する", () => {
		const { request } = createTestProject(
			"run_c¦ode",
			"# $1 [code]: command\n# $@ [code | 'noop']: remaining commands\nrun_code() { : }\n",
		);

		const hover = zHover(request);

		expect(hover).toMatchObject({
			contents: { value: expect.stringContaining("$1 [code]:") },
		});
		const hover2 = zHover(request);

		expect(hover2).toMatchObject({
			contents: { value: expect.stringContaining("$@ [code | 'noop']:") },
		});
	});
}

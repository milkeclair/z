import { describe, expect, test } from "vitest";
import { hydrate } from "./parameterFixture";

describe("parseFunctionDocumentation", () => {
	describe("引数の型アノテーションを読む場合", () => {
		test("名前付き引数にcode型と任意指定を付加する", checkNamed);
		test("位置引数にcode型を付加する", checkPosition);
		test("可変長引数にcode型と任意指定を付加する", checkRest);
	});
});

function checkNamed() {
	const comment = "# $behavior? [code]: commands to execute";
	const kind = "namedParameterDoc";
	const isOptional = true;

	const result = hydrate(comment);

	expect(result.file.diagnostics.hydrationDiagnostics).toEqual([]);
	expect(result.documentation?.sections.parameters).toMatchObject([
		{
			kind,
			annotation: {
				optional: isOptional,
				valueType: "code",
				description: "commands to execute",
			},
		},
	]);
	const parameter = result.documentation?.sections.parameters[0];

	expect(
		parameter &&
			result.content.slice(
				parameter.range.start.offset,
				parameter.range.end.offset,
			),
	).toBe(comment);
}

function checkPosition() {
	const comment = "# $1 [code]: commands to execute";
	const kind = "positionalParameterDoc";
	const isOptional = false;

	const result = hydrate(comment);

	expect(result.file.diagnostics.hydrationDiagnostics).toEqual([]);
	expect(result.documentation?.sections.parameters).toMatchObject([
		{
			kind,
			annotation: {
				optional: isOptional,
				valueType: "code",
				description: "commands to execute",
			},
		},
	]);
	const parameter = result.documentation?.sections.parameters[0];

	expect(
		parameter &&
			result.content.slice(
				parameter.range.start.offset,
				parameter.range.end.offset,
			),
	).toBe(comment);
}

function checkRest() {
	const comment = "# $@? [code]: commands to execute";
	const kind = "restParameterDoc";
	const isOptional = true;

	const result = hydrate(comment);

	expect(result.file.diagnostics.hydrationDiagnostics).toEqual([]);
	expect(result.documentation?.sections.parameters).toMatchObject([
		{
			kind,
			annotation: {
				optional: isOptional,
				valueType: "code",
				description: "commands to execute",
			},
		},
	]);
	const parameter = result.documentation?.sections.parameters[0];

	expect(
		parameter &&
			result.content.slice(
				parameter.range.start.offset,
				parameter.range.end.offset,
			),
	).toBe(comment);
}

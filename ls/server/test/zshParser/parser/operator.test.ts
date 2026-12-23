import { describe, expect, test } from "vitest";
import { parse } from "./helper";
import { sublistFromItem } from "./sublistFromItem";

describe("Parser.parse", () => {
	describe("演算子を解析する場合", () => {
		pipelineCases();
		logicalCases();
		continuationCases();
	});
});

function pipelineCases() {
	test("pipelineはoperatorと後続commandをrestに持つ", () => {
		const sublist = sublistFromItem(
			parse("foo |& bar | baz\n").ast.body.items[0],
		);

		expect(sublist.first.first.kind).toBe("simpleCommand");
		expect(
			sublist.first.rest.map((continuation) => continuation.operator.type),
		).toEqual(["pipeErr", "pipe"]);
		expect(
			sublist.first.rest.map((continuation) =>
				continuation.command.kind === "simpleCommand"
					? continuation.command.invocation.commandName?.value
					: continuation.command.kind,
			),
		).toEqual(["bar", "baz"]);
	});

	test("sublistはlogicalOperatorと後続pipelineをrestに持つ", () => {
		const sublist = sublistFromItem(
			parse("foo && bar || baz\n").ast.body.items[0],
		);

		expect(
			sublist.rest.map((continuation) => continuation.operator.type),
		).toEqual(["andIf", "orIf"]);
		expect(
			sublist.rest.map((continuation) =>
				continuation.pipeline.first.kind === "simpleCommand"
					? continuation.pipeline.first.invocation.commandName?.value
					: continuation.pipeline.first.kind,
			),
		).toEqual(["bar", "baz"]);
	});
}

function logicalCases() {
	test("logicalOperator直後の改行は後続pipelineの前で継続として読む", () => {
		const result = parse("foo &&\n  bar ||\n  baz\n");
		const sublist = sublistFromItem(result.ast.body.items[0]);

		expect(result.diagnostics).toEqual([]);
		expect(
			sublist.rest.map((continuation) => continuation.operator.type),
		).toEqual(["andIf", "orIf"]);
		expect(
			sublist.rest.map((continuation) =>
				continuation.pipeline.first.kind === "simpleCommand"
					? continuation.pipeline.first.invocation.commandName?.value
					: continuation.pipeline.first.kind,
			),
		).toEqual(["bar", "baz"]);
	});

	test("pipelineOperator直後の改行は後続commandの前で継続として読む", () => {
		const result = parse("foo |\n  bar |&\n  baz\n");
		const sublist = sublistFromItem(result.ast.body.items[0]);

		expect(result.diagnostics).toEqual([]);
		expect(
			sublist.first.rest.map((continuation) => continuation.operator.type),
		).toEqual(["pipe", "pipeErr"]);
		expect(
			sublist.first.rest.map((continuation) =>
				continuation.command.kind === "simpleCommand"
					? continuation.command.invocation.commandName?.value
					: continuation.command.kind,
			),
		).toEqual(["bar", "baz"]);
	});
}

function continuationCases() {
	test("pipelineModifierは1つだけ保持する", () => {
		const result = parse("! coproc foo\n");
		const sublist = sublistFromItem(result.ast.body.items[0]);

		expect(sublist.first.prefix.modifier?.type).toBe("bang");
		expect(result.diagnostics).toMatchObject([
			{
				kind: "unexpectedToken",
			},
		]);
		expect(
			sublist.first.first.kind === "simpleCommand"
				? sublist.first.first.invocation.commandName?.value
				: null,
		).toBe("foo");
	});

	test("timeはpipeline全体のtimingとして保持する", () => {
		const result = parse("time ! echo ok | cat\n");
		const sublist = sublistFromItem(result.ast.body.items[0]);

		expect(result.diagnostics).toEqual([]);
		expect(sublist.first.prefix.timing).toMatchObject({
			kind: "pipelineTiming",
		});
		expect(sublist.first.prefix.modifier?.type).toBe("bang");
		expect(
			sublist.first.first.kind === "simpleCommand"
				? sublist.first.first.invocation.commandName?.value
				: null,
		).toBe("echo");
		expect(
			sublist.first.rest.map((continuation) =>
				continuation.command.kind === "simpleCommand"
					? continuation.command.invocation.commandName?.value
					: continuation.command.kind,
			),
		).toEqual(["cat"]);
	});
}

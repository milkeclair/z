import { describe, expect, test, vi } from "vitest";
import type { AstNode } from "../../../src/zshParser/ast";
import { createQueryContext } from "../../../src/zshParser/ast/traversal/createQueryContext";
import { findAll } from "../../../src/zshParser/ast/traversal/findAll";
import { locate } from "../../../src/zshParser/ast/traversal/query";
import { walk } from "../../../src/zshParser/ast/traversal/walk";
import { parse } from "./helper";

describe("walk", () => {
	describe("構文木を探索する場合", () => {
		heredocCases();
		test("構文と関連参照を区別し、共有ノードを一回だけ訪問する", checkShared);
		test("leading doc、構文の最深ノード、EOFを検索する", checkLeading);
		test("skipとstopで探索範囲を制御する", checkControl);
	});
});

function heredocCases() {
	test("heredocのrangeが重なる後続コマンドを検索する", () => {
		const source = "cat <<EOF; [[ -n x ]]\nbody\nEOF\n";
		const query = createQueryContext(parse(source).ast);

		expect(locate(query, source.indexOf("-n"))).toMatchObject({
			kind: "syntax",
			node: { kind: "opaqueCommand" },
		});
	});

	test("複数heredocの演算子とそれぞれの終端の所有者を検索する", () => {
		const source = "cat <<A <<B\none\nA\ntwo\nB\n";
		const file = parse(source).ast;
		const redirects = findAll({ root: file, kind: "redirect" });
		const query = createQueryContext(file);

		expect(locate(query, source.indexOf("<<B"))?.node).toBe(redirects[1]);
		expect(locate(query, source.indexOf("\nA\n") + 1)?.node).toBe(redirects[0]);
		expect(locate(query, source.indexOf("\nB\n") + 1)?.node).toBe(redirects[1]);
	});
}

function checkShared() {
	const file = parse(
		'source config.zsh\n# docs\nhelper() { print "$name" }\n',
	).ast;
	const syntaxObserver = vi.fn<(node: AstNode) => undefined>();
	const relatedObserver = vi.fn<(node: AstNode) => undefined>();
	walk({ root: file, visit: syntaxObserver });
	walk({
		root: file,
		visit: relatedObserver,
		options: { includeRelated: true },
	});
	const syntax = syntaxObserver.mock.calls.map(([node]) => node);
	const related = relatedObserver.mock.calls.map(([node]) => node);

	expect(syntax.filter((node) => node.kind === "comment")).toEqual([]);
	expect(
		related.filter((node) => node.kind === "word" && node.raw === "config.zsh"),
	).toHaveLength(1);
	const definition = findAll({ root: file, kind: "functionDefinition" })[0];

	expect(definition.header.leadingDoc?.comments[0]).toBe(file.comments[0]);
	expect(related.filter((node) => node === file.comments[0])).toHaveLength(1);
}

function checkLeading() {
	const source = '# docs\nhelper() { print "$name" }\n';
	const file = parse(source).ast;
	const query = createQueryContext(file);

	expect(locate(query, 2)).toMatchObject({
		kind: "comment",
		node: file.comments[0],
		target: findAll({ root: file, kind: "functionDefinition" })[0],
	});
	const location = locate(query, source.indexOf("name") + 1);

	expect(location).toMatchObject({
		kind: "syntax",
		node: { kind: "variableName", value: "name" },
	});

	if (location?.kind !== "syntax") {
		throw new Error("syntax location required");
	}

	expect(location.path[0]).toBe(file);
	expect(location.path.at(-1)).toBe(location.node);
	expect(locate(query, source.length)).toMatchObject({
		kind: "syntax",
		node: file.source.eof,
	});
	expect(locate(query, -1)).toBeNull();
	expect(locate(query, source.length + 1)).toBeNull();
}

function checkControl() {
	const file = parse("helper() { print inner }\nprint outer\n").ast;
	const observed = vi.fn<(value: string) => void>();
	walk({
		root: file,
		visit: (node) => {
			if (node.kind === "functionDefinition") {
				return "skip";
			}

			if (node.kind === "word") {
				observed(node.raw);
			}
		},
	});

	expect(observed.mock.calls.map(([value]) => value)).toEqual([
		"print",
		"outer",
	]);
	const visitor = vi.fn<() => "stop">(() => "stop");
	walk({ root: file, visit: visitor });

	expect(visitor).toHaveBeenCalledTimes(1);
}

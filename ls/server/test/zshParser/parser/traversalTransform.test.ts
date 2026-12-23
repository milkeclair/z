import { describe, expect, test } from "vitest";
import { numberRange } from "../../../src/util/numberRange";
import type {
	CommandNode,
	FileNode,
	GroupCommandNode,
} from "../../../src/zshParser/ast";
import { createQueryContext } from "../../../src/zshParser/ast/traversal/createQueryContext";
import { findAll } from "../../../src/zshParser/ast/traversal/findAll";
import { mapAst } from "../../../src/zshParser/ast/traversal/map";
import { locate } from "../../../src/zshParser/ast/traversal/query";
import { commandFromItem } from "./commandFromItem";
import { parse } from "./helper";

const GROUP_COUNT = 10000;

const MIN_PATH_LENGTH = 50000;

describe("walk", () => {
	describe("構文木を探索する場合", () => {
		test("変換は元ASTを保持し、semanticの共有参照も更新する", checkTransform);
		test(
			"1万段のASTでwalk、map、位置検索をスタックに依存せず実行する",
			checkDepth,
		);
	});
});

function checkTransform() {
	const original = parse("source config.zsh").ast;
	const transformed = mapAst({
		file: original,
		transform: (node) => {
			if (node.kind === "word" && node.raw === "config.zsh") {
				const decorated = { ...node, testFlag: true };

				return decorated;
			}

			return node;
		},
	});
	const command = commandFromItem(transformed.body.items[0]);
	const before = commandFromItem(original.body.items[0]);

	if (
		command.kind !== "simpleCommand" ||
		command.semantic.role !== "source" ||
		before.kind !== "simpleCommand"
	) {
		throw new Error("source command required");
	}

	expect(command.invocation.arguments[0]).toBe(command.semantic.source.target);
	expect(command.invocation.arguments[0]).not.toBe(
		before.invocation.arguments[0],
	);
	expect("testFlag" in before.invocation.arguments[0]).toBe(false);
	expect(mapAst({ file: original, transform: (node) => node })).toBe(original);
}

function checkDepth() {
	const sample = parse("echo ok").ast;
	const first = sample.body.items[0];

	if (first.sublist.kind !== "sublist") {
		throw new Error("sublist required");
	}

	const initialCommand: CommandNode = first.sublist.first.first;
	const range = initialCommand.range;
	const command = nestedGroups(range, initialCommand);
	const file: FileNode = {
		...sample,
		body: {
			...sample.body,
			items: [
				{
					...first,
					sublist: {
						...first.sublist,
						first: { ...first.sublist.first, first: command },
					},
				},
			],
		},
	};

	expect(findAll({ root: file, kind: "groupCommand" })).toHaveLength(
		GROUP_COUNT,
	);
	expect(mapAst({ file, transform: (node) => node })).toBe(file);
	const location = locate(createQueryContext(file), 1);

	if (location?.kind !== "syntax") {
		throw new Error("syntax location required");
	}

	expect(location.path.length).toBeGreaterThan(MIN_PATH_LENGTH);
}

function nestedGroups(
	range: CommandNode["range"],
	initialCommand: CommandNode,
) {
	const command = numberRange({
		start: 0,
		end: GROUP_COUNT,
	}).reduce<CommandNode>((previous) => {
		const group: GroupCommandNode = {
			kind: "groupCommand",
			range,
			block: { openBrace: range, closeBrace: range, always: null },
			postBodyRedirects: [],
			body: {
				kind: "list",
				range,
				items: [
					{
						kind: "listItem",
						range,
						terminator: null,
						sublist: {
							kind: "sublist",
							range,
							rest: [],
							first: {
								kind: "pipeline",
								range,
								prefix: { timing: null, modifier: null },
								rest: [],
								first: previous,
							},
						},
					},
				],
			},
		};

		return group;
	}, initialCommand);

	return command;
}

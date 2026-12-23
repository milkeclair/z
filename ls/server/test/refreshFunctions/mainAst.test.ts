import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { Lexer } from "../../src/zshParser/lexer";
import { document } from "./document";
import { createSnapshotFixture } from "./mainFixture";

describe("refreshFunctionSnapshot", () => {
	describe("プロジェクトと文書を同期する場合", () => {
		test(
			"文書ASTと関数索引は同じhydrationを参照し、呼び出し編集では索引を再利用する",
			checkAst,
		);
		test(
			"workspace外の開いた文書は探索用に保持し、候補へ混ぜず、close時に解放する",
			checkIsolation,
		);
	});
});

function checkAst() {
	const root = createSnapshotFixture();
	const definition = document({
		root,
		file: "definitions.zsh",
		version: 1,
		content: "helper() { : }\n",
	});
	const caller = document({
		root,
		file: "caller.zsh",
		version: 1,
		content: "helper x\n",
	});
	const first = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [definition, caller],
	});
	const file = first.hydrator.files.get("definitions.zsh");

	expect(first.documents.get(definition.uri)?.file).toBe(file);
	expect(first.targets.get("helper")?.[0].definition).toBe(
		file?.index.functions[0].definition,
	);
	const spy = vi.spyOn(Lexer, "tokenize");
	const next = refreshFunctionSnapshot({
		previous: first,
		projectRoot: root,
		documents: [
			definition,
			document({
				root,
				file: "caller.zsh",
				version: 2,
				content: "helper y\n",
			}),
		],
	});

	expect(spy).toHaveBeenCalledTimes(1);
	expect(next.targets).toBe(first.targets);
	expect(next.documents.get(definition.uri)).toBe(
		first.documents.get(definition.uri),
	);
}

function checkIsolation() {
	const root = createSnapshotFixture();
	const external = document({
		root: path.dirname(root),
		file: "external.zsh",
		version: 1,
		content: "external() { : }\n",
	});
	const first = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [external],
	});

	expect(first.targets.size).toBe(0);
	expect(first.hydrator.files.size).toBe(0);
	expect(first.documents.get(external.uri)?.file.index.functions[0].name).toBe(
		"external",
	);
	const spy = vi.spyOn(Lexer, "tokenize");
	const same = refreshFunctionSnapshot({
		previous: first,
		projectRoot: root,
		documents: [external],
	});

	expect(same).toBe(first);
	expect(spy).not.toHaveBeenCalled();
	const closed = refreshFunctionSnapshot({
		previous: same,
		projectRoot: root,
		documents: [],
	});

	expect(closed.documents.size).toBe(0);
	expect(first.documents.size).toBe(1);
}

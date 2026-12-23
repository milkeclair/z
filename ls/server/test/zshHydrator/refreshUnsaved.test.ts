import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { createZshHydrator } from "../../src/zshHydrator/createZshHydrator";
import { directivesOf } from "../../src/zshHydrator/directivesOf";
import { documentationOf } from "../../src/zshHydrator/documentationOf";
import { refreshZshHydrator } from "../../src/zshHydrator/hydrator";
import { document } from "./refreshDocument";
import { createHydrationFixture } from "./refreshFixture";

describe("refreshZshHydrator", () => {
	describe("ファイルの読み込みと再利用を行う場合", () => {
		test(
			"未保存テキストを優先し、版変更で古い付加情報を置き換える",
			checkUnsaved,
		);
		test("新規bufferとdot名を扱い、project外の文書を除外する", checkBuffer);
	});
});

function checkUnsaved() {
	const root = createHydrationFixture();
	fs.writeFileSync(
		path.join(root, "sample.zsh"),
		"# $1: disk\nhelper() { : }\n",
	);
	const first = createZshHydrator(root);
	const opened = document({
		root,
		name: "sample.zsh",
		version: 1,
		content: "# $name?: unsaved\nhelper() { : } # zls: ignore\n",
	});
	const live = refreshZshHydrator({
		previous: first,
		projectRoot: root,
		documents: [opened],
	});
	const entry = live.files.get("sample.zsh");

	expect(entry).toBeDefined();

	if (!entry) {
		throw new Error("entry required");
	}

	expect(
		documentationOf(entry.index.functions[0].definition)?.sections.parameters,
	).toMatchObject([
		{
			kind: "namedParameterDoc",
			name: "name",
			annotation: { optional: true },
		},
	]);
	expect(entry.syntax.ast.comments.flatMap(directivesOf)).toHaveLength(1);
	expect(
		refreshZshHydrator({
			previous: live,
			projectRoot: root,
			documents: [opened],
		}).files.get("sample.zsh"),
	).toBe(entry);
	checkEdits({ root, live, entry });
}

function checkBuffer() {
	const root = createHydrationFixture();
	const docState = createZshHydrator(root);
	const result = refreshZshHydrator({
		previous: docState,
		projectRoot: root,
		documents: [
			document({
				root,
				name: "..helper.zsh",
				version: 1,
				content: "helper() { : }\n",
			}),
			document({
				root,
				name: "new.zsh",
				version: 1,
				content: "new_function() { : }\n",
			}),
			document({
				root: path.dirname(root),
				name: "outside.zsh",
				version: 1,
				content: "outside() { : }\n",
			}),
		],
	});

	expect([...result.files.keys()].toSorted()).toEqual([
		"..helper.zsh",
		"new.zsh",
	]);
}

function checkEdits({
	root,
	live,
	entry,
}: {
	readonly root: string;
	readonly live: ReturnType<typeof createZshHydrator>;
	readonly entry: Pick<
		import("../../src/zshHydrator").ZshFileHydration,
		"syntax" | "index"
	>;
}) {
	const edited = document({
		root,
		name: "sample.zsh",
		version: 2,
		content: "helper() { : }\n",
	});
	const refreshed = refreshZshHydrator({
		previous: live,
		projectRoot: root,
		documents: [edited],
	});
	const next = refreshed.files.get("sample.zsh");

	if (!next) {
		throw new Error("entry required");
	}

	expect(next.syntax.ast).not.toBe(entry.syntax.ast);
	expect(documentationOf(next.index.functions[0].definition)).toBeNull();
	expect(next.syntax.ast.comments).toEqual([]);
	expect(entry.syntax.ast.comments.flatMap(directivesOf)).toHaveLength(1);
	const closed = refreshZshHydrator({
		previous: refreshed,
		projectRoot: root,
		documents: [],
	});

	expect(
		documentationOf(
			closed.files.get("sample.zsh")?.index.functions[0].definition ??
				entry.index.functions[0].definition,
		)?.sections.parameters,
	).toMatchObject([
		{ kind: "positionalParameterDoc", annotation: { description: "disk" } },
	]);
}

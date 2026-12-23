import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { createFunctionSnapshot } from "../../src/refreshFunctions/createFunctionSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { document } from "./document";
import { createSnapshotFixture } from "./mainFixture";

describe("refreshFunctionSnapshot", () => {
	describe("プロジェクトと文書を同期する場合", () => {
		test("保存・close・disk削除と文書の開き直しを反映する", checkSave);
		workspaceCases();
	});
});

function checkSave() {
	const root = createSnapshotFixture();
	const file = path.join(root, "sample.zsh");
	fs.writeFileSync(file, "disk() { : }\n");
	const first = refreshFunctionSnapshot({
		projectRoot: root,
		documents: [
			document({
				root,
				file: "sample.zsh",
				version: 1,
				content: "live() { : }\n",
			}),
		],
	});
	fs.writeFileSync(file, "saved() { : }\n");
	const saved = refreshFunctionSnapshot({
		previous: first,
		projectRoot: root,
		documents: [
			document({
				root,
				file: "sample.zsh",
				version: 2,
				content: "saved() { : }\n",
			}),
		],
	});
	const closed = refreshFunctionSnapshot({
		previous: saved,
		projectRoot: root,
		documents: [],
	});

	expect(closed.functions[0].name).toBe("saved");
	const reopened = refreshFunctionSnapshot({
		previous: closed,
		projectRoot: root,
		documents: [
			document({
				root,
				file: "sample.zsh",
				version: 1,
				content: "other() { : }\n",
			}),
		],
	});

	expect(reopened.functions[0].name).toBe("other");
	fs.unlinkSync(file);

	expect(
		refreshFunctionSnapshot({
			previous: reopened,
			projectRoot: root,
			documents: [],
		}).functions,
	).toEqual([]);
	expect(first.functions[0].name).toBe("live");
}

function workspaceCases() {
	test("workspace外・非file URI・対象外拡張子を追加しない", () => {
		const root = createSnapshotFixture();
		const result = refreshFunctionSnapshot({
			projectRoot: root,
			documents: [
				document({
					root: path.dirname(root),
					file: "outside.zsh",
					version: 1,
					content: "outside() { : }\n",
				}),
				document({
					root,
					file: "ignored.txt",
					version: 1,
					content: "ignored() { : }\n",
				}),
				TextDocument.create(
					"untitled:new.zsh",
					"shellscript",
					1,
					"untitled() { : }\n",
				),
			],
		});

		expect(result.functions).toEqual([]);
	});

	test("空の互換ビューを別の接続と共有しない", () => {
		const first = createFunctionSnapshot();
		const second = createFunctionSnapshot();

		expect(first.functions).not.toBe(second.functions);
		expect(first.fileProjections).not.toBe(second.fileProjections);
		expect(first.hydrator.files.size).toBe(0);
	});
}

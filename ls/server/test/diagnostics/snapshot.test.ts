import { describe, expect, test, vi } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import * as facts from "../../src/diagnostics/facts";
import { validateTextDocument } from "../../src/diagnostics/main";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { refreshFunctionSnapshot } from "../../src/refreshFunctions/main";
import { environmentReference } from "./environmentReference";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("refreshDiagnosticSnapshot", () => {
	describe("制御コメントと診断キャッシュを利用する場合", () => {
		test(
			"制御コメントをhydrationから取得し、文字列やexampleのignoreを適用しない",
			checkIgnored,
		);
		test(
			"変更のない解析結果を再利用し、呼び出し編集では他ファイルを再走査しない",
			checkReuse,
		);
	});
});

function checkIgnored() {
	const project2 = createDiagnosticProject({
		content: "greet # zls: ignore\n",
	});

	const diagnostics2 = validateTextDocument(project2);

	expect(semantic(diagnostics2)).toEqual([]);
	const project3 = createDiagnosticProject({
		content: "greet # zls: ignore missing-positional-argument\n",
	});

	const diagnostics3 = validateTextDocument(project3);

	expect(semantic(diagnostics3)).toEqual([]);
	const project4 = createDiagnosticProject({
		content: 'greet "# zls: ignore"\n',
	});

	const diagnostics4 = validateTextDocument(project4);

	expect(semantic(diagnostics4)).toHaveLength(1);
	const project5 = createDiagnosticProject({
		content: "greet # zls: ignored\n",
	});

	const diagnostics5 = validateTextDocument(project5);

	expect(semantic(diagnostics5)).toHaveLength(1);
	const project = createDiagnosticProject({
		content: "# example:\n#   zls: ignore\ngreet() { : }\n",
		definitions: "",
	});

	expect(
		project.diagnostics.files.get(project.textDocument.uri)?.items,
	).toEqual([]);
}

function checkReuse() {
	const environment = environmentReference.read();

	const project = createDiagnosticProject({ content: "greet one two\n" });
	const spy = vi.spyOn(facts, "collectFileFacts");

	expect(
		refreshDiagnosticSnapshot({
			snapshot: project.snapshot,
			environment,
			previous: project.diagnostics,
		}),
	).toBe(project.diagnostics);
	const changed = TextDocument.create(
		project.textDocument.uri,
		"shellscript",
		2,
		"greet one\n",
	);
	const snapshot = refreshFunctionSnapshot({
		projectRoot: project.root,
		documents: [changed],
		previous: project.snapshot,
	});
	const next = refreshDiagnosticSnapshot({
		snapshot,
		environment,
		previous: project.diagnostics,
	});

	expect(spy).toHaveBeenCalledTimes(1);
	expect(next.files.get(project.definitionUri)).toBe(
		project.diagnostics.files.get(project.definitionUri),
	);
	const diagnostics2 = validateTextDocument({
		diagnostics: next,
		textDocument: changed,
	});

	expect(semantic(diagnostics2)).toHaveLength(1);
	const diagnostics3 = validateTextDocument({
		diagnostics: next,
		textDocument: project.textDocument,
	});

	expect(diagnostics3).toEqual([]);
}

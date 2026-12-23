import { describe, expect, test } from "vitest";
import { validateTextDocument } from "../../src/diagnostics/main";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("validateTextDocument", () => {
	describe("コマンド名を解決する場合", () => {
		moduleCases();
		networkCases();
		unloadCases();
	});
});

function moduleCases() {
	test("zsh/zselectのzselectを解決する", () => {
		const module = "zsh/zselect";
		const command = "zselect";

		const project = createDiagnosticProject({
			content: "zmodload " + module + "\n" + command + "\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("zsh/systemのsysreadを解決する", () => {
		const module = "zsh/system";
		const command = "sysread";

		const project = createDiagnosticProject({
			content: "zmodload " + module + "\n" + command + "\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("zsh/systemのzsystemを解決する", () => {
		const module = "zsh/system";
		const command = "zsystem";

		const project = createDiagnosticProject({
			content: "zmodload " + module + "\n" + command + "\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});
}

function networkCases() {
	test("zsh/net/tcpのztcpを解決する", () => {
		const module = "zsh/net/tcp";
		const command = "ztcp";

		const project = createDiagnosticProject({
			content: "zmodload " + module + "\n" + command + "\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("zsh/datetimeのstrftimeを解決する", () => {
		const module = "zsh/datetime";
		const command = "strftime";

		const project = createDiagnosticProject({
			content: "zmodload " + module + "\n" + command + "\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("読み込み宣言のないmodule builtinは未定義として残す", () => {
		const project = createDiagnosticProject({
			content: "zpty\nzselect\nsysread\nzsystem\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toHaveLength(4);
	});
}

function unloadCases() {
	test("アンロード指定を読み込み宣言にしない", () => {
		const option = "-u";

		const project = createDiagnosticProject({
			content: "zmodload " + option + " zsh/zpty\nzpty\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{ code: "undefined-command" },
		]);
	});

	test("存在確認を読み込み宣言にしない", () => {
		const option = "-e";

		const project = createDiagnosticProject({
			content: "zmodload " + option + " zsh/zpty\nzpty\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{ code: "undefined-command" },
		]);
	});

	test("一覧表示を読み込み宣言にしない", () => {
		const option = "-L";

		const project = createDiagnosticProject({
			content: "zmodload " + option + " zsh/zpty\nzpty\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{ code: "undefined-command" },
		]);
	});
}

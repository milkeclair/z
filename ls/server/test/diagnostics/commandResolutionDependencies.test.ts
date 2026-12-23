import { describe, expect, test } from "vitest";
import { validateTextDocument } from "../../src/diagnostics/main";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("validateTextDocument", () => {
	describe("コマンド名を解決する場合", () => {
		dependenciesCases();
		test("featureの存在確認を読み込み宣言にしない", checkFeature);
		test(
			"静的なmodule名とbuiltinのautoload・feature指定を解決する",
			checkStaticModule,
		);
	});
});

function dependenciesCases() {
	test("依存関係の照会を読み込み宣言にしない", () => {
		const option = "-d";

		const project = createDiagnosticProject({
			content: "zmodload " + option + " zsh/zpty\nzpty\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{ code: "undefined-command" },
		]);
	});

	test("feature一覧を読み込み宣言にしない", () => {
		const option = "-Fl";

		const project = createDiagnosticProject({
			content: "zmodload " + option + " zsh/zpty\nzpty\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{ code: "undefined-command" },
		]);
	});

	test("featureの有効一覧を読み込み宣言にしない", () => {
		const option = "-FL";

		const project = createDiagnosticProject({
			content: "zmodload " + option + " zsh/zpty\nzpty\n",
		});

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{ code: "undefined-command" },
		]);
	});
}

function checkFeature() {
	const option = "-Fe";

	const project = createDiagnosticProject({
		content: "zmodload " + option + " zsh/zpty\nzpty\n",
	});

	const diagnostics = validateTextDocument(project);

	expect(semantic(diagnostics)).toMatchObject([{ code: "undefined-command" }]);
}

function checkStaticModule() {
	for (const source of [
		'builtin zmodload -is -- "zsh/zpty"\nzpty\n',
		"zmodload -ab fixture/module fixture-module-builtin\nfixture-module-builtin\n",
		"zmodload -Fa fixture/module +b:fixture-module-builtin\nfixture-module-builtin\n",
		"zmodload -F zsh/system b:sysread -b:zsystem\nsysread\n",
	]) {
		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	}

	for (const source of [
		'zmodload "$module"\nzpty\n',
		"zmodload fixture/unknown\nzpty\n",
		"zmodload -F zsh/system b:sysread -b:zsystem\nzsystem\n",
		"zmodload -F zsh/zpty\nzpty\n",
		"zmodload -F zsh/system b:sysread -b:sysread\nsysread\n",
		"command -v zmodload zsh/zpty\nzpty\n",
		"print zmodload zsh/zpty\nzpty\n",
	]) {
		const project2 = createDiagnosticProject({ content: source });

		const diagnostics2 = validateTextDocument(project2);

		expect(semantic(diagnostics2)).toMatchObject([
			{ code: "undefined-command" },
		]);
	}
}

import { describe, expect, test } from "vitest";
import { analyzeEmbeddedCode } from "../../src/embeddedCode";
import { createDiagnosticProject } from "./embeddedFixture";

describe("analyzeEmbeddedCode", () => {
	describe("型アノテーションのあるコード引数を診断する場合", () => {
		test("一つの呼び出しの複数コード引数でも合計予算を守る", checkLimit);
	});
});

function checkLimit() {
	const project = createDiagnosticProject(
		"run_code 'missing-one' 'missing-two'\n",
		'# $@ [code]: commands\nrun_code() { print "$@" }\n',
	);
	const report = project.diagnostics.files.get(project.textDocument.uri);

	if (!report) {
		throw new Error("caller report expected");
	}

	const items = analyzeEmbeddedCode({
		snapshot: project.snapshot,
		file: report.input.file,
		calls: report.facts.calls,
		context: project.diagnostics.context,
		limits: { maxText: 20 },
	}).diagnostics;

	expect(
		items.filter((item) => item.code === "embedded-analysis-limit"),
	).toHaveLength(1);
	expect(
		items.filter((item) => item.code === "undefined-command"),
	).toHaveLength(1);
}

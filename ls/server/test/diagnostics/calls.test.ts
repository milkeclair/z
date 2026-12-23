import { describe, expect, test } from "vitest";
import { validateTextDocument } from "../../src/diagnostics/main";
import { semantic } from "./semantic";
import { createDiagnosticProject } from "./shellProject";

describe("validateTextDocument", () => {
	describe("呼び出しの引数を診断する場合", () => {
		ordinaryCases();
		literalCases();
		substitutionCases();
	});
});

function ordinaryCases() {
	test("一般名の関数・正確なコマンドrangeと位置番号で不足を判定する", () => {
		const project = createDiagnosticProject({ content: '  "greet" one\n' });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{
				code: "missing-positional-argument",
				message: "Missing required argument(s): $2",
				range: {
					start: { line: 0, character: 2 },
					end: { line: 0, character: 9 },
				},
			},
		]);
		const project2 = createDiagnosticProject({
			content: "greet one two\n",
			definitions: '# $3: third\ngreet() { print "$3" }\n',
		});

		const diagnostics2 = validateTextDocument(project2);

		expect(semantic(diagnostics2)).toMatchObject([
			{ message: "Missing required argument(s): $3" },
		]);
	});

	test("通常の引数にある関数名を呼び出しにしない", () => {
		const source = "print greet\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});
}

function literalCases() {
	test("文字列中の関数名を呼び出しにしない", () => {
		const source = 'print "greet"\n';

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("コメント中の関数名を呼び出しにしない", () => {
		const source = "# greet\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("リダイレクト先の関数名を呼び出しにしない", () => {
		const source = "print > greet\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("複数行の引用を一つの引数として数える", () => {
		const source = 'greet "one\ntwo" three\n';

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});
}

function substitutionCases() {
	test("コマンド置換の中の呼び出しを診断する", () => {
		const source = 'print "$(greet one two)"\n';

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("行継続でつながる引数を同じ呼び出しで数える", () => {
		const source = "greet one " + "\\" + "\n two\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toEqual([]);
	});

	test("パイプの後のコマンドを引数に数えない", () => {
		const source = "greet one | print two\n";

		const project = createDiagnosticProject({ content: source });

		const diagnostics = validateTextDocument(project);

		expect(semantic(diagnostics)).toMatchObject([
			{ code: "missing-positional-argument" },
		]);
	});
}

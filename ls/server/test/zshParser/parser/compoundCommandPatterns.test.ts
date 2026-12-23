import { describe, expect, test } from "vitest";
import { commandFromItem } from "./commandFromItem";
import { parse } from "./helper";

describe("Parser.parse", () => {
	describe("複合コマンドを解析する場合", () => {
		patternsCases();
		redirectsCases();
		reservedCases();
	});
});

function patternsCases() {
	test("caseの複数patternと各終端を区別する", () => {
		const result = parse(
			'case "$x" in a|b) print one ;& c) print two ;| *) print end ;; esac',
		);

		expect(result.diagnostics).toEqual([]);
		const command = commandFromItem(result.ast.body.items[0]);

		if (command.kind !== "caseCommand") {
			throw new Error("case command required");
		}

		expect(command.subject?.raw).toBe('"$x"');
		expect(command.arms.map(patterns)).toEqual([["a", "b"], ["c"], ["*"]]);
		expect(command.arms.map((arm) => arm.ending.termination)).toEqual([
			";&",
			";|",
			";;",
		]);
	});

	test("ifは終端まで複合構文ASTとして読む", () => {
		const result = parse("if [[ $x = y ]]; then echo ok; fi\n");
		const command = commandFromItem(result.ast.body.items[0]);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(1);
		expect(command).toMatchObject({
			kind: "ifCommand",
			syntax: {
				raw: "if [[ $x = y ]]; then echo ok; fi",
				close: {
					start: {
						offset: 31,
					},
				},
			},
		});
	});
}

function redirectsCases() {
	test("while後のredirectは同じ複合構文ASTに保持する", () => {
		const result = parse('while read line; do echo $line; done <<< "$names"\n');
		const command = commandFromItem(result.ast.body.items[0]);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(1);
		expect(command).toMatchObject({
			kind: "whileCommand",
			syntax: {
				raw: 'while read line; do echo $line; done <<< "$names"',
				postBodyRedirects: [
					{
						operator: "<<<",
						target: {
							raw: '"$names"',
						},
					},
				],
			},
		});
		expect(result.ast.body.items[0]?.terminator?.type).toBe("newline");
	});

	test("改行後のredirectは複合構文ASTに入れない", () => {
		const result = parse(
			'while read line; do echo $line; done\n<<< "$names"\n',
		);
		const command = commandFromItem(result.ast.body.items[0]);

		expect(result.diagnostics).toEqual([]);
		expect(result.ast.body.items).toHaveLength(2);
		expect(command).toMatchObject({
			kind: "whileCommand",
			syntax: { postBodyRedirects: [] },
		});
	});
}

function reservedCases() {
	test("reserved wordはcommand先頭のときだけ複合コマンドの終端にする", () => {
		const result = parse(
			"if true; then echo fi; fi\nwhile true; do echo done; done\ncase x in x) echo esac;; esac\n",
		);

		expect(result.diagnostics).toEqual([]);
		const commandCount = 3;
		expect(result.ast.body.items).toHaveLength(commandCount);
		expect(commandFromItem(result.ast.body.items[0])).toMatchObject({
			kind: "ifCommand",
			syntax: { raw: "if true; then echo fi; fi" },
		});
		expect(commandFromItem(result.ast.body.items[1])).toMatchObject({
			kind: "whileCommand",
			syntax: { raw: "while true; do echo done; done" },
		});
		expect(commandFromItem(result.ast.body.items[2])).toMatchObject({
			kind: "caseCommand",
			syntax: { raw: "case x in x) echo esac;; esac" },
		});
	});

	test("算術forのヘッダ内でcomment化した文字列があってもdoneまで読む", () => {
		const result = parse(
			`for (( i=1; i<=\${#str}; i++ )); do\n  echo $i\ndone\n`,
		);
		const command = commandFromItem(result.ast.body.items[0]);

		expect(result.diagnostics).toEqual([]);
		expect(command).toMatchObject({
			kind: "forCommand",
			syntax: {
				close: {
					start: {
						offset: 45,
					},
				},
			},
		});
	});
}

function patterns(
	arm: Pick<import("../../../src/zshParser/ast").CaseArmNode, "patterns">,
) {
	return arm.patterns.map((word) => word.raw);
}

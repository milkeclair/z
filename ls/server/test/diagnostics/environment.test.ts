import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { readShellEnvironment } from "../../src/diagnostics/environment";
import { createDiagnosticProject } from "./environmentFixture";

const TEST_TIMEOUT_MS = 15000;

describe("readShellEnvironment", () => {
	describe("シェルのコマンド情報を取得する場合", () => {
		shellCases();
		test(
			"時間制限で起動したprocess groupを終了する",
			checkTimeout,
			TEST_TIMEOUT_MS,
		);
	});
});

function shellCases() {
	test("実Zshの外部コマンド・builtin・alias・autoloadと関数を取得する", async () => {
		const project = createDiagnosticProject();
		const environment = await readShellEnvironment({ env: project.env });

		expect(environment.kind).toBe("available");

		if (environment.kind !== "available") {
			throw new Error(environment.reason);
		}

		expect(environment.symbols.commands.has("fixture-command")).toBe(true);
		expect(environment.symbols.builtins.has("print")).toBe(true);
		expect(environment.symbols.aliases.has("fixture-alias")).toBe(true);
		expect(environment.symbols.functions.has("fixture-function")).toBe(true);
		expect(environment.symbols.functions.has("fixture-autoload")).toBe(true);
		expect(fs.existsSync(path.join(project.root, "autoload-executed"))).toBe(
			false,
		);
	});

	test("commandのbuiltin解決に関わる実Zshオプションも保持する", async () => {
		const project = createDiagnosticProject();
		fs.appendFileSync(
			path.join(project.root, ".zshrc"),
			"\nsetopt POSIX_BUILTINS\n",
		);
		const result = await readShellEnvironment({ env: project.env });

		expect(result.kind === "available" && result.commandBuiltins).toBe(true);
	});

	test("起動失敗は未解決のまま返す", async () => {
		const project = createDiagnosticProject();

		expect(
			await readShellEnvironment({
				env: { ...project.env, PATH: path.join(project.root, "bin") },
			}),
		).toEqual({ kind: "unavailable", reason: "spawn" });
	});
}

async function checkTimeout() {
	const project = createDiagnosticProject();
	const pidFile = path.join(project.root, "pids");
	fs.writeFileSync(
		path.join(project.root, ".zshrc"),
		'sleep 10 &\nprint -r -- "$$ $!" > ' + JSON.stringify(pidFile) + "\nwait\n",
	);

	expect(
		await readShellEnvironment({ env: project.env, timeoutMs: 3000 }),
	).toEqual({
		kind: "unavailable",
		reason: "timeout",
	});
	const pids = fs.readFileSync(pidFile, "utf8").trim().split(" ");
	await expect
		.poll(() =>
			pids.every((pid) => {
				try {
					return (
						fs.readFileSync("/proc/" + pid + "/stat", "utf8").split(" ")[2] ===
						"Z"
					);
				} catch {
					return true;
				}
			}),
		)
		.toBe(true);
}

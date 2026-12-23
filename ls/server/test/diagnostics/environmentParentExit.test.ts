import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { readShellEnvironment } from "../../src/diagnostics/environment";
import { parseShellEnvironment } from "../../src/diagnostics/parseShellEnvironment";
import { createDiagnosticProject } from "./environmentFixture";

const PROBE_TIMEOUT_MS = 10000;

describe("readShellEnvironment", () => {
	describe("シェルのコマンド情報を取得する場合", () => {
		test(
			"呼び出し元Nodeの終了時にも検査用process groupを停止する",
			checkParentExit,
			PROBE_TIMEOUT_MS,
		);
		test("過大な起動出力を制限する", checkOverflow);
		test("通常の起動出力を読み飛ばし、不完全な結果は採用しない", checkStartup);
	});
});

async function checkParentExit() {
	const project = createDiagnosticProject();
	const pidFile = path.join(project.root, "pids");
	const source = prepareProbe(project, pidFile);
	const child = spawn(process.execPath, ["-e", source], {
		env: project.env,
		stdio: ["ignore", "ignore", "ignore", "ipc"],
	});
	const readPids = (): readonly string[] =>
		fs.existsSync(pidFile)
			? fs.readFileSync(pidFile, "utf8").trim().split(" ")
			: [];

	try {
		await expect
			.poll(() => fs.existsSync(pidFile), { timeout: 3000 })
			.toBe(true);
		const pids = readPids();
		child.send("exit");

		await expect.poll(() => child.exitCode, { timeout: 3000 }).toBe(0);
		await expect
			.poll(
				() =>
					pids.every((pid) => {
						try {
							return (
								fs
									.readFileSync("/proc/" + pid + "/stat", "utf8")
									.split(" ")[2] === "Z"
							);
						} catch {
							return true;
						}
					}),
				{ timeout: 1500 },
			)
			.toBe(true);
	} finally {
		if (child.exitCode === null) {
			child.kill("SIGKILL");
		}

		const leader = readPids()[0];

		if (leader) {
			try {
				process.kill(-Number(leader), "SIGKILL");
			} catch {}
		}
	}
}

async function checkOverflow() {
	const project = createDiagnosticProject();

	expect(await readShellEnvironment({ env: project.env, maxBytes: 8 })).toEqual(
		{
			kind: "unavailable",
			reason: "output-limit",
		},
	);
}

function checkStartup() {
	const zero = String.fromCharCode(0);
	const result = parseShellEnvironment(
		["startup\n__ZLS_ENV_V1__", "command", "a b", "__ZLS_ENV_END__", ""].join(
			zero,
		),
	);

	expect(
		result.kind === "available" && result.symbols.commands.has("a b"),
	).toBe(true);

	for (const kind of ["toString", "constructor", "__proto__"]) {
		expect(
			parseShellEnvironment(
				["__ZLS_ENV_V1__", kind, "x", "__ZLS_ENV_END__", ""].join(zero),
			),
		).toEqual({
			kind: "unavailable",
			reason: "invalid-output",
		});
	}

	expect(parseShellEnvironment("incomplete")).toEqual({
		kind: "unavailable",
		reason: "invalid-output",
	});
	expect(
		parseShellEnvironment(["__ZLS_ENV_V1__", "command", "x", ""].join(zero))
			.kind,
	).toBe("unavailable");
}

function prepareProbe(
	project: ReturnType<typeof createDiagnosticProject>,
	pidFile: string,
) {
	fs.writeFileSync(
		path.join(project.root, ".zshrc"),
		[
			"sleep 10 &",
			'print -r -- "$$ $!" > ' + JSON.stringify(pidFile),
			"wait",
		].join("\n"),
	);
	const modulePath = path.resolve(
		__dirname,
		"../../dist/diagnostics/environment.js",
	);
	const source =
		"const {readShellEnvironment}=require(" +
		JSON.stringify(modulePath) +
		'); void readShellEnvironment({timeoutMs:10000}); process.on("message",()=>process.exit(0));';

	return source;
}

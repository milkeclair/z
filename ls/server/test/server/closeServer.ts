import { expect } from "vitest";
import {
	ExitNotification,
	type ProtocolConnection,
	ShutdownRequest,
} from "vscode-languageserver/node";
import type { TestServer } from "./client";
import { withRequestTimeout } from "./withRequestTimeout";

export async function closeServer(
	connection: ProtocolConnection,
	{ child, trace, exited }: TestServer,
) {
	try {
		if (child.exitCode === null) {
			await withRequestTimeout(connection.sendRequest(ShutdownRequest.type));
			await connection.sendNotification(ExitNotification.type);
		}

		const code = await withRequestTimeout(exited);
		const stderr = trace.read().stderr;

		expect(code, stderr).toBe(0);
		expect(stderr).toBe("");
	} finally {
		connection.dispose();

		if (child.exitCode === null) {
			child.kill("SIGKILL");
		}

		await withRequestTimeout(exited);
	}
}

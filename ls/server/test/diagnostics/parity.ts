import { expect } from "vitest";
import { refreshDiagnosticSnapshot } from "../../src/project/refreshDiagnosticSnapshot";
import { environmentReference } from "./contractCacheEnvironmentReference";
import type { DiagnosticState } from "./contractCacheFixture";

export function parity(progress: DiagnosticState): void {
	const fresh = refreshDiagnosticSnapshot({
		snapshot: progress.snapshot,
		environment: environmentReference.read(),
	});

	expect([...progress.diagnostics.files.keys()]).toEqual([
		...fresh.files.keys(),
	]);

	for (const [uri, report] of progress.diagnostics.files) {
		expect(report.items).toEqual(fresh.files.get(uri)?.items);
	}
}

import type { DiagnosticState } from "./contractCacheFixture";

export function messages(progress: DiagnosticState, uri: string): string[] {
	return (
		progress.diagnostics.files.get(uri)?.items.map((item) => item.message) ?? []
	);
}

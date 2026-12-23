import type { DelimiterKind, Frame } from "./index";

export function frameOf(kind: DelimiterKind): Frame {
	return { kind, cases: [], commandStart: true };
}

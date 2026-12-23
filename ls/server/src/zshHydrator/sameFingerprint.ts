import type { Fingerprint } from "./entry";

export function sameFingerprint(
	left: Fingerprint,
	right: Fingerprint,
): boolean {
	if (left.kind !== right.kind) {
		return false;
	} else if (left.kind === "disk" && right.kind === "disk") {
		return (
			left.mtimeMs === right.mtimeMs &&
			left.ctimeMs === right.ctimeMs &&
			left.size === right.size
		);
	} else if (left.kind === "document" && right.kind === "document") {
		return (
			left.version === right.version &&
			left.length === right.length &&
			left.content === right.content
		);
	} else {
		return false;
	}
}

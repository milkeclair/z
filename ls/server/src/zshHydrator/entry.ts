import fs from "fs";
import type { ZshFileHydration } from "./fileHydration";

export type DiskFingerprint = {
	readonly kind: "disk";
	readonly mtimeMs: number;
	readonly ctimeMs: number;
	readonly size: number;
};

export type DocumentFingerprint = {
	readonly kind: "document";
	readonly content: string;
	readonly version: number;
	readonly length: number;
};

export type Fingerprint = DiskFingerprint | DocumentFingerprint;

export type ZshHydrationEntry = ZshFileHydration & {
	readonly fingerprint: Fingerprint;
};

export function isRegularFile(filename: string): boolean {
	try {
		return fs.statSync(filename).isFile();
	} catch (error) {
		if (
			error instanceof Error &&
			"code" in error &&
			(error.code === "ENOENT" ||
				error.code === "ENOTDIR" ||
				error.code === "EISDIR")
		) {
			return false;
		}

		throw error;
	}
}

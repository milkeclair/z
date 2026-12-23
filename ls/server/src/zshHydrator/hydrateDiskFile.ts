import fs from "fs";
import path from "path";
import type { DiskFingerprint, ZshHydrationEntry } from "./entry";
import { createZshFileHydration } from "./fileHydration";
import type { ZshHydrator } from "./hydrator";
import { sameFingerprint } from "./sameFingerprint";

export function hydrateDiskFile({
	previous,
	projectRoot,
	relativePath,
}: {
	readonly previous: ZshHydrator;
	readonly projectRoot: string;
	readonly relativePath: string;
}): ZshHydrationEntry | null {
	try {
		const absolutePath = path.join(projectRoot, relativePath);
		const stat = fs.statSync(absolutePath);

		if (!stat.isFile()) {
			return null;
		}

		const fingerprint: DiskFingerprint = {
			kind: "disk",
			mtimeMs: stat.mtimeMs,
			ctimeMs: stat.ctimeMs,
			size: stat.size,
		};
		const cached = previous.files.get(relativePath);

		if (cached && sameFingerprint(cached.fingerprint, fingerprint)) {
			return cached;
		} else {
			return {
				...createZshFileHydration({
					sourceFile: absolutePath,
					file: relativePath,
					content: fs.readFileSync(absolutePath, "utf-8"),
					options: previous.options,
				}),
				fingerprint,
			};
		}
	} catch (error) {
		if (
			error instanceof Error &&
			"code" in error &&
			(error.code === "ENOENT" ||
				error.code === "ENOTDIR" ||
				error.code === "EISDIR")
		) {
			return null;
		}

		throw error;
	}
}

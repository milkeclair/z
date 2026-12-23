import type { ZshHydrator } from "./hydrator";
import type { DocumentInput } from "./inputs";

export function mergeDocuments({
	disk,
	documents,
	previous,
}: {
	readonly disk: Pick<ZshHydrator, "diskPaths" | "files">;
	readonly documents: readonly DocumentInput[];
	readonly previous: ZshHydrator;
}) {
	const diskEntries = [...disk.diskPaths].toSorted().flatMap((filename) => {
		const entry = disk.files.get(filename);

		return entry ? [entry] : [];
	});
	const openEntries = documents.flatMap((input) => {
		const entry = disk.files.get(input.relativePath);

		return entry && !disk.diskPaths.has(input.relativePath) ? [entry] : [];
	});

	return {
		...previous,
		diskPaths: disk.diskPaths,
		files: new Map(
			[...diskEntries, ...openEntries].map((entry) => [
				entry.origin.file,
				entry,
			]),
		),
	};
}

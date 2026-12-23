import { castDraft } from "immer";
import type { TextDocuments } from "vscode-languageserver/node";
import type { TextDocument } from "vscode-languageserver-textdocument";
import { produce } from "../util/collections";
import { createProjectHydrator } from "./createProjectHydrator";
import type { HydrationOptions } from "./directive";
import { EmptyZshHydrator } from "./emptyZshHydrator";
import { isRegularFile, type ZshHydrationEntry } from "./entry";
import { hydrateDiskFile } from "./hydrateDiskFile";
import { hydrateOpenDocument } from "./hydrateOpenDocument";
import { type DocumentInput, relativeProjectPath } from "./inputs";
import { isTrackedPath } from "./isTrackedPath";
import { openProjectDocuments } from "./openProjectDocuments";

export type ZshHydrator = {
	readonly projectRoot: string;
	readonly options: HydrationOptions;
	readonly files: ReadonlyMap<string, ZshHydrationEntry>;
	readonly diskPaths: ReadonlySet<string>;
};

type RefreshOptions = {
	readonly options?: HydrationOptions;
	readonly previous: ZshHydrator;
	readonly projectRoot: string;
	readonly documents: readonly TextDocument[] | TextDocuments<TextDocument>;
	// バッファの変更と同時にこれらのディスクパスを照合する。省略すると全走査する。
	// 相対パスはprojectRootを基準に解決する。
	readonly changedPaths?: readonly string[];
};

export function refreshZshHydrator({
	previous,
	projectRoot,
	documents,
	options = previous.options,
	changedPaths,
}: RefreshOptions): ZshHydrator {
	if (projectRoot === "") {
		return { ...EmptyZshHydrator, options };
	}

	const compatible =
		previous.projectRoot === projectRoot &&
		JSON.stringify(previous.options) === JSON.stringify(options);
	const inputs = openProjectDocuments(projectRoot, documents);
	const prior = compatible ? previous : { ...EmptyZshHydrator, options };
	const next =
		changedPaths !== undefined && compatible
			? updateProjectHydrator({
					previous: prior,
					documents: inputs,
					changedPaths,
				})
			: createProjectHydrator({
					previous: prior,
					projectRoot,
					options,
					documents: inputs,
				});
	const priorPaths = [...previous.files.keys()];

	if (
		compatible &&
		next.diskPaths.size === previous.diskPaths.size &&
		[...next.diskPaths].every((file) => previous.diskPaths.has(file)) &&
		next.files.size === previous.files.size &&
		[...next.files].every(
			([file, entry], index) =>
				priorPaths[index] === file && previous.files.get(file) === entry,
		)
	) {
		return previous;
	}

	return next;
}

function updateProjectHydrator({
	previous,
	documents,
	changedPaths,
}: {
	readonly previous: ZshHydrator;
	readonly documents: readonly DocumentInput[];
	readonly changedPaths: readonly string[];
}): ZshHydrator {
	const { pending, open } = pendingPaths({ documents, changedPaths, previous });

	const disk = produce(
		{ files: previous.files, diskPaths: previous.diskPaths },
		(draft) => {
			for (const filename of pending) {
				const document = open.get(filename);

				if (document) {
					syncOpenPath({ filename, document, diskPaths: draft.diskPaths });

					continue;
				}

				const entry = isTrackedPath(filename)
					? hydrateDiskFile({
							previous,
							projectRoot: previous.projectRoot,
							relativePath: filename,
						})
					: null;

				if (entry) {
					draft.files.set(filename, castDraft(entry));
					draft.diskPaths.add(filename);
				} else {
					draft.files.delete(filename);
					draft.diskPaths.delete(filename);
				}
			}

			for (const input of documents) {
				draft.files.set(
					input.relativePath,
					castDraft(hydrateOpenDocument({ previous, input })),
				);
			}
		},
	);

	return mergeDocuments({ disk, documents, previous });
}

function pendingPaths({
	documents,
	changedPaths,
	previous,
}: {
	readonly documents: readonly DocumentInput[];
	readonly changedPaths: readonly string[];
	readonly previous: ZshHydrator;
}) {
	const open = new Map(documents.map((input) => [input.relativePath, input]));
	const changed = changedPaths
		.map((filename) => relativeProjectPath(previous.projectRoot, filename))
		.filter((filename): filename is string => filename !== null);
	const closed = [...previous.files].flatMap(([filename, entry]) =>
		entry.fingerprint.kind === "document" && !open.has(filename)
			? [filename]
			: [],
	);
	const added = documents
		.filter((input) => !previous.files.has(input.relativePath))
		.map((input) => input.relativePath);
	const pending = new Set([...changed, ...closed, ...added]);

	return { pending, open };
}

function mergeDocuments({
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

function syncOpenPath({
	filename,
	document,
	diskPaths,
}: {
	readonly filename: string;
	readonly document: Pick<DocumentInput, "absolutePath">;
	readonly diskPaths: Set<string>;
}) {
	if (isTrackedPath(filename) && isRegularFile(document.absolutePath)) {
		diskPaths.add(filename);
	} else {
		diskPaths.delete(filename);
	}
}

import type { ZshFileHydration, ZshHydrator } from "../zshHydrator";
import {
	type FileFunctionProjections,
	type FunctionProjection,
	projectFileFunctions,
} from "./projection";

/** 現在のファイル単位の変換結果を再利用し、hydratorの順序で候補を統合する。 */
export function projectFunctions(
	hydrator: Pick<ZshHydrator, "files">,
	previous: FileFunctionProjections = new Map(),
): FunctionProjection & {
	readonly fileProjections: FileFunctionProjections;
} {
	const entries: readonly (readonly [ZshFileHydration, FunctionProjection])[] =
		[...hydrator.files.values()]
			.filter((entry) => entry.index.functions.length > 0)
			.map((entry) => [
				entry,
				previous.get(entry) ?? projectFileFunctions(entry),
			]);
	const projections = entries.map(([, projection]) => projection);
	const targets = projections.flatMap((projection) =>
		[...projection.targets.values()].flat(),
	);

	return {
		functions: projections.flatMap((projection) => projection.functions),
		targets: Map.groupBy(targets, (target) => target.name),
		fileProjections: new Map(entries),
	};
}

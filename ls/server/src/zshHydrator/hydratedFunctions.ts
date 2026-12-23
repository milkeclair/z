import type { HydratedFunction } from "./fileHydration";
import type { ZshHydrator } from "./hydrator";

export function hydratedFunctions(
	hydrator: Pick<ZshHydrator, "files">,
): readonly HydratedFunction[] {
	return [...hydrator.files.values()].flatMap((entry) => [
		...entry.index.functions,
	]);
}

import type { HydratedFunction } from "./fileHydration";
import type { ZshHydrator } from "./hydrator";

export function functionsFromZshHydrator(
	hydrator: ZshHydrator,
): readonly HydratedFunction[] {
	return [...hydrator.files.values()].flatMap((entry) => [
		...entry.index.functions,
	]);
}

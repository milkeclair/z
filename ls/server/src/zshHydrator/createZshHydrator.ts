import type { HydrationOptions } from "./directive";
import { EmptyZshHydrator } from "./emptyZshHydrator";
import { refreshZshHydrator, type ZshHydrator } from "./hydrator";

export function createZshHydrator(
	projectRoot: string,
	options: HydrationOptions = {},
): ZshHydrator {
	return refreshZshHydrator({
		previous: EmptyZshHydrator,
		projectRoot,
		documents: [],
		options,
	});
}

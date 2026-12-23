import type { ZshHydrator } from "./hydrator";

export const EmptyZshHydrator: ZshHydrator = {
	projectRoot: "",
	options: {},
	files: new Map(),
	diskPaths: new Set(),
};

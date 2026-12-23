import { EmptyZshHydrator } from "../zshHydrator/emptyZshHydrator";
import type { FunctionSnapshot } from "./main";

export function createFunctionSnapshot(): FunctionSnapshot {
	return {
		hydrator: EmptyZshHydrator,
		functions: [],
		targets: new Map(),
		documents: new Map(),
		fileProjections: new Map(),
	};
}

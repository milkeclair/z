import type { PrecommandModifierType } from "../../../../ast";
import { Dash } from "./dash";

export function precommandModifierType(
	value: string,
): PrecommandModifierType | null {
	if (value === Dash) {
		return "dash";
	} else if (
		value === "builtin" ||
		value === "command" ||
		value === "exec" ||
		value === "noglob" ||
		value === "nocorrect"
	) {
		return value;
	} else {
		return null;
	}
}

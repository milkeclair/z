import type { Result } from "../document/type";
import type { Func, FuncArg } from "../getFunctions/type";
import { argumentDescription } from "./argumentDescription";
import { argumentDisplay } from "./argumentDisplay";

export function argumentMarkdown({
	func,
	arg,
	doc,
}: {
	readonly func: Pick<Func, "name">;
	readonly arg: FuncArg;
	readonly doc: Pick<Result, "parameters">;
}): string {
	const description = argumentDescription(doc.parameters, arg);
	const header = `\`${func.name} ${argumentDisplay(arg)}\``;

	if (!description) {
		return header;
	}

	return `${header}\n\n${description}`;
}

import type { Result } from "../document/type";
import type { FuncArg } from "../getFunctions/type";

export function argumentDescription(
	parameters: Result["parameters"],
	arg: FuncArg,
): string {
	const isRest = arg.name === "@" || arg.name === "*";
	const name = arg.isNamed || isRest ? arg.name : arg.position.toString();
	const patterns = [
		`$${name}`,
		`$${name}:`,
		`$${name}?:`,
		name,
		`${name}:`,
		`${name}?:`,
	];
	const parameter = parameters.find((parameter) =>
		patterns.includes(parameter.name),
	);

	return parameter?.description ?? "";
}

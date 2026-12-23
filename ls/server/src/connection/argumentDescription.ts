import type { Result } from "../document/type";
import type { FuncArg } from "../getFunctions/type";

function argumentName(arg: FuncArg): string {
	if (arg.isNamed) {
		return arg.name;
	}

	if (arg.name === "@" || arg.name === "*") {
		return arg.name;
	}

	return arg.position.toString();
}

export function argumentDescription(doc: Result | null, arg: FuncArg): string {
	if (!doc) {
		return "";
	}

	const name = argumentName(arg);
	const patterns = [
		`$${name}`,
		`$${name}:`,
		`$${name}?:`,
		name,
		`${name}:`,
		`${name}?:`,
	];
	const parameter = doc.parameters.find((parameter) =>
		patterns.includes(parameter.name),
	);

	return parameter?.description ?? "";
}

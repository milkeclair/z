import type { FuncArg } from "../getFunctions/type";
import { argumentType } from "./functionDoc";

function argumentToken(arg: FuncArg): string {
	if (arg.isNamed) {
		return `${arg.name}=`;
	}

	if (arg.name === "@" || arg.name === "*") {
		return "$" + arg.name;
	}

	return "$" + arg.position.toString();
}

/** 呼び出し用の引数表記へ、型アノテーションを付ける。 */
export function argumentDisplay(arg: FuncArg): string {
	const { annotation: type } = arg;
	const annotation = argumentType({ annotation: type });

	return argumentToken(arg) + (annotation ? " " + annotation : "");
}

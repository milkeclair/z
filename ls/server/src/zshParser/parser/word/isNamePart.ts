import { isAsciiDigit } from "./isAsciiDigit";
import { isNameStart } from "./isNameStart";

export function isNamePart(char: string): boolean {
	return isNameStart(char) || isAsciiDigit(char);
}

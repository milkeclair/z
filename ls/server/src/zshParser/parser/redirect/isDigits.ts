import { isAsciiDigit } from "./isAsciiDigit";

export function isDigits(value: string): boolean {
	return value.length > 0 && [...value].every(isAsciiDigit);
}

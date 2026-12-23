import { SpecialCharacters } from "../character";

export function isHorizontalWhitespace(char: string): boolean {
	return char === SpecialCharacters.space || char === SpecialCharacters.tab;
}

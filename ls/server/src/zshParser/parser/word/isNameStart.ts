const Underscore = "_";

export function isNameStart(char: string): boolean {
	return char === Underscore || isAsciiLetter(char);
}

function isAsciiLetter(char: string): boolean {
	return (char >= "a" && char <= "z") || (char >= "A" && char <= "Z");
}

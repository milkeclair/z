export function parameterName(raw: string): string | null {
	if (!raw.startsWith("$")) {
		return null;
	}

	const name =
		raw[1] === "{" && raw.endsWith("}") ? raw.slice(2, -1) : raw.slice(1);

	if (
		name === "@" ||
		name === "*" ||
		(name.length > 0 && [...name].every((char) => char >= "0" && char <= "9"))
	) {
		return name;
	}

	const bracket = name.indexOf("[");

	if (
		bracket > 0 &&
		name.endsWith("]") &&
		Array.from(name.slice(0, bracket)).every(
			(char, index) =>
				char === "_" ||
				(char >= "a" && char <= "z") ||
				(char >= "A" && char <= "Z") ||
				(index > 0 && char >= "0" && char <= "9"),
		)
	) {
		const key = name.slice(bracket + 1, -1);

		if (
			key.length &&
			[...key].every(
				(char) =>
					char === "_" ||
					(char >= "a" && char <= "z") ||
					(char >= "A" && char <= "Z") ||
					(char >= "0" && char <= "9"),
			)
		) {
			return key;
		}
	}

	return null;
}

import { delimitedEnd } from "./index";
import { unquoteDelimiter } from "./unquoteDelimiter";

export function hereDocDelimiter(
	raw: string,
	shouldStripTabs = false,
): {
	readonly delimiter: string;
	readonly quoted: boolean;
} {
	return unquoteDelimiter({
		raw,
		stripTabs: shouldStripTabs,
		commandEnd: (start) =>
			delimitedEnd({
				text: raw,
				start: start + 1,
				kind: "paren",
				mode: "hereDocWord",
			}),
	});
}

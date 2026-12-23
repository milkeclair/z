import type { QuoteKind } from "./index";

export function quoteKind(current: QuoteKind, next: QuoteKind): QuoteKind {
	if (current === "none") {
		return next;
	} else if (current === next) {
		return current;
	} else {
		return "mixed";
	}
}

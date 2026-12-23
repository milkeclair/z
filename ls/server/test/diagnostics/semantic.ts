import type { validateTextDocument } from "../../src/diagnostics/main";

export const semantic = (items: ReturnType<typeof validateTextDocument>) =>
	items.filter((item) =>
		[
			"missing-positional-argument",
			"missing-named-argument",
			"undefined-command",
		].includes(item.code ?? ""),
	);

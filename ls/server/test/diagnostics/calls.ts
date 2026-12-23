import type { Diagnostics } from "../../src/diagnostics/type";

export const calls = (items: readonly Diagnostics[]) =>
	items.filter((item) =>
		[
			"undefined-command",
			"missing-positional-argument",
			"missing-named-argument",
		].includes(item.code ?? ""),
	);

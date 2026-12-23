import type { ChildCursor } from "./children";
import { concat } from "./concat";

export function many(
	...groups: readonly (ChildCursor | null)[]
): ChildCursor | null {
	return groups.reduceRight<ChildCursor | null>(
		(rest, group) => concat(group, () => rest),
		null,
	);
}

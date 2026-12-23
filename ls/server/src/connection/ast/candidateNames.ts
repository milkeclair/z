import type { CodeProgram } from "../../embeddedCode";
import type { FunctionSnapshot } from "../../refreshFunctions/main";
import { again } from "../../util/again";
import { done } from "../../util/done";
import { loop } from "../../util/loop";
import { makeSet } from "../../util/makeSet";
import { unionValues } from "../../util/unionValues";
import type { Cursor } from "./cursor";

/** 内側のローカルな名前を候補へ加え、公開索引は変更しない。 */
export function candidateNames(
	snapshot: Pick<FunctionSnapshot, "targets">,
	cursor: Cursor,
): ReadonlySet<string> {
	type Names = {
		readonly program: CodeProgram | undefined;
		readonly names: ReadonlySet<string>;
	};

	const initial: Names = {
		program: cursor.program,
		names: unionValues(
			makeSet(snapshot.targets.keys()),
			cursor.targets?.keys() ?? [],
		),
	};

	return loop<Names, ReadonlySet<string>>(initial, (current) =>
		current.program
			? again({
					program: current.program.nesting.parent,
					names: unionValues(
						current.names,
						current.program.scope.targets.keys(),
					),
				})
			: done(new Set(current.names)),
	);
}

import { pathToFileURL } from "url";
import type { Cursor } from "../connection/ast/cursor";
import type { CodeProgram } from "../embeddedCode";
import type { FunctionSnapshot } from "../refreshFunctions/main";
import type { FunctionTarget } from "../refreshFunctions/target";
import { again } from "../util/again";
import { done } from "../util/done";
import { loop } from "../util/loop";

function closest(
	candidates: readonly FunctionTarget[],
	offset: number,
): FunctionTarget | null {
	return (
		candidates.findLast(
			(target) => target.location.nameNode.range.start.offset <= offset,
		) ??
		candidates[0] ??
		null
	);
}

export function resolveFunction({
	snapshot,
	name,
	cursor,
}: {
	readonly snapshot: Pick<FunctionSnapshot, "targets">;
	readonly name: string;
	readonly cursor: Pick<Cursor, "file" | "program" | "targets"> & {
		readonly position: Pick<Cursor["position"], "offset">;
	};
}): FunctionTarget | null {
	type Search = {
		readonly program: CodeProgram | undefined;
		readonly offset: number;
	};

	return loop<Search, FunctionTarget | null>(
		{ program: cursor.program, offset: cursor.position.offset },
		(current) => {
			if (current.program) {
				const local = closest(
					current.program.scope.targets.get(name) ?? [],
					current.offset,
				);

				return local
					? done(local)
					: again({
							program: current.program.nesting.parent,
							offset: current.program.sourceText.word.range.start.offset,
						});
			}

			const own = closest(cursor.targets?.get(name) ?? [], current.offset);

			if (own) {
				return done(own);
			}

			const candidates = snapshot.targets.get(name) ?? [];
			const uri = fileUri(cursor.file.origin.sourceFile);
			const local = candidates.filter(
				(candidate) => candidate.location.uri === uri,
			);

			return done(closest(local, current.offset) ?? candidates[0] ?? null);
		},
	);
}

function fileUri(sourceFile: string): string {
	return pathToFileURL(sourceFile).href;
}

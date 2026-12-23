import type { CodeProgram } from "../../embeddedCode";
import { codeOffset } from "../../embeddedCode/codeOffset";
import type { ZshFileHydration } from "../../zshHydrator";

export function embeddedPosition({
	programs,
	cached,
	inputOffset,
}: {
	readonly programs: readonly CodeProgram[];
	readonly cached: { readonly file: ZshFileHydration };
	readonly inputOffset: number;
}) {
	const scoped = programs.reduce<{
		readonly program: CodeProgram | undefined;
		readonly offset: number;
	}>(
		(previous, candidate) => {
			if (
				candidate.scope.root !== cached.file ||
				(previous.program &&
					candidate.nesting.depth <= previous.program.nesting.depth)
			) {
				return previous;
			}

			const mapped = codeOffset(candidate.mapping.source, inputOffset);

			return mapped === null
				? previous
				: { program: candidate, offset: mapped };
		},
		{ program: undefined, offset: inputOffset },
	);

	return scoped;
}

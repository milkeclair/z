import type { FunctionSnapshot } from "../refreshFunctions/main";
import { resolveFunction } from "../resolution/resolveFunction";
import type { ZshFileHydration } from "../zshHydrator";
import type { FunctionDefinitionNode } from "../zshParser/ast";
import type { CallScope } from "./calls";
import { localDefinitions } from "./localDefinitions";

/** 既存の前方参照の動作を保ちながら、直前にある最も近い定義を優先する。 */
function localDefinition({
	definitions,
	name,
	offset,
}: {
	readonly definitions: ReadonlyMap<string, readonly FunctionDefinitionNode[]>;
	readonly name: string;
	readonly offset: number;
}) {
	const candidates = definitions.get(name) ?? [];

	return (
		candidates.findLast(
			(definition) => definition.range.start.offset <= offset,
		) ?? candidates[0]
	);
}

export function callResolver({
	snapshot,
	file,
	scopes: parents,
}: {
	readonly snapshot: FunctionSnapshot;
	readonly file: ZshFileHydration;
	readonly scopes: readonly CallScope[];
}) {
	const local = localDefinitions(snapshot, file);
	const scopes = parents.map((scope) => ({
		...scope,
		definitions: localDefinitions(snapshot, scope.file),
	}));
	const origin = scopes.at(-1);

	return (name: string, offset: number) => {
		const inherited = scopes
			.map((scope) =>
				localDefinition({
					definitions: scope.definitions,
					name,
					offset: scope.offset,
				}),
			)
			.find((target) => target !== undefined);

		return (
			localDefinition({
				definitions: local,
				name,
				offset: offset,
			}) ??
			inherited ??
			resolveFunction({
				snapshot,
				name,
				cursor: {
					file: origin?.file ?? file,
					position: { offset: origin?.offset ?? offset },
				},
			})?.definition
		);
	};
}

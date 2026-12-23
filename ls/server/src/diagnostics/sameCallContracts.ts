import type { FunctionTargets } from "../refreshFunctions/target";
import type { ParameterDoc } from "../zshHydrator";
import { documentationOf } from "../zshHydrator/documentationOf";

function sameParameter(left: ParameterDoc, right: ParameterDoc): boolean {
	if (
		left.kind !== right.kind ||
		left.annotation.optional !== right.annotation.optional ||
		left.annotation.valueType !== right.annotation.valueType
	) {
		return false;
	}

	const literals = new Set(left.annotation.literalValues ?? []);
	const otherLiterals = new Set(right.annotation.literalValues ?? []);

	if (
		literals.size !== otherLiterals.size ||
		![...literals].every((value) => otherLiterals.has(value))
	) {
		return false;
	}

	switch (left.kind) {
		case "positionalParameterDoc":
			return right.kind === left.kind && left.position === right.position;
		case "namedParameterDoc":
			return right.kind === left.kind && left.name === right.name;
		case "restParameterDoc":
			return right.kind === left.kind && left.parameter === right.parameter;
	}
}

// 未編集の呼び出し元は候補の順序・URI・引数の契約に依存する。定義の
// オフセットと説明文は現在のproviderのsnapshotに属し、診断には含めない。
// 関連する定義位置を診断に追加する場合は、その位置も比較に含める。
export function sameCallContracts(
	left: FunctionTargets,
	right: FunctionTargets,
): boolean {
	if (left === right) {
		return true;
	}

	if (left.size !== right.size) {
		return false;
	}

	return [...left].every(([name, candidates]) => {
		const next = right.get(name);

		return (
			next !== undefined &&
			candidates.length === next.length &&
			candidates.every((target, index) => {
				const other = next[index];

				if (
					!target ||
					!other ||
					target.name !== other.name ||
					target.location.uri !== other.location.uri
				) {
					return false;
				}

				if (target.definition === other.definition) {
					return true;
				}

				return sameParameters(
					documentationOf(target.definition)?.sections.parameters ?? [],
					documentationOf(other.definition)?.sections.parameters ?? [],
				);
			})
		);
	});
}

function sameParameters(
	parameters: readonly ParameterDoc[],
	other: readonly ParameterDoc[],
) {
	return (
		parameters.length === other.length &&
		parameters.every((parameter, index) =>
			sameParameter(parameter, other[index]),
		)
	);
}

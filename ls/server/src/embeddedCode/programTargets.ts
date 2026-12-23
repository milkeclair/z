import { projectFileFunctions } from "../refreshFunctions/projection";
import type { FunctionTargets } from "../refreshFunctions/target";
import type { ZshFileHydration } from "../zshHydrator";
import { codeRange } from "./codeRange";
import type { CodeSourceMap } from "./sourceMap";

/** 内側の定義を公開索引へ加えず、表示位置だけを元のファイルへ対応付ける。 */
export function programTargets({
	file,
	source,
	name,
}: {
	readonly file: ZshFileHydration;
	readonly source: CodeSourceMap;
	readonly name: string;
}): FunctionTargets {
	return new Map(
		[...projectFileFunctions(file).targets].map(([key, targets]) => [
			key,
			targets.map((target) => ({
				...target,
				source,
				info: {
					...target.info,
					file: name,
					line:
						codeRange(source, target.location.nameNode.range).start.line + 1,
				},
			})),
		]),
	);
}

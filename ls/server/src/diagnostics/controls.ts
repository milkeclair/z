import type { ZshFileHydration } from "../zshHydrator";
import { directivesOf } from "../zshHydrator";

export type IgnoreControls = ReadonlyMap<number, ReadonlySet<string>>;

/** 付加済みコメントから制御情報を集める。説明文や例示内の文字列では診断を抑制しない。 */
export function collectIgnoreControls(file: ZshFileHydration): IgnoreControls {
	const entries = file.syntax.ast.comments.flatMap((comment) =>
		directivesOf(comment).flatMap(
			(directive): readonly (readonly [number, ReadonlySet<string>])[] =>
				directive.action.namespace === "zls" &&
				directive.action.command === "ignore"
					? [
							[
								comment.range.start.line,
								new Set(
									directive.action.arguments.map((argument) => argument.value),
								),
							],
						]
					: [],
		),
	);

	return new Map(entries);
}

/** 行全体の抑制、または指定された診断コードの抑制に一致するか判定する。 */
export function ignored({
	controls,
	line,
	code,
}: {
	readonly controls: IgnoreControls;
	readonly line: number;
	readonly code?: string;
}): boolean {
	const codes = controls.get(line);

	return (
		codes !== undefined &&
		(codes.size === 0 || (code !== undefined && codes.has(code)))
	);
}

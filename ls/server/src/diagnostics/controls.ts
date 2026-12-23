import type { ZshFileHydration } from "../zshHydrator";
import { directivesOf } from "../zshHydrator/directivesOf";

export type IgnoreControls = ReadonlyMap<number, ReadonlySet<string>>;

/** 付加済みコメントから制御情報を集める。説明文や例示内の文字列では診断を抑制しない。 */
export function collectIgnoreControls(
	file: Pick<ZshFileHydration, "syntax">,
): IgnoreControls {
	const entries = file.syntax.ast.comments.flatMap((comment) =>
		directivesOf(comment).flatMap(
			(directive): readonly (readonly [number, ReadonlySet<string>])[] =>
				directive.action.namespace === "zls" &&
				directive.action.command === "ignore"
					? [
							[
								comment.range.start.line,
								new Set(directive.action.arguments.map(argumentValue)),
							],
						]
					: [],
		),
	);

	return new Map(entries);
}

function argumentValue(argument: { readonly value: string }) {
	return argument.value;
}

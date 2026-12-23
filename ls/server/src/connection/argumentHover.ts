import type { FunctionSnapshot } from "../refreshFunctions/main";
import { MarkupKind } from "../vscode_type";
import {
	activeArgument,
	argumentAt,
	calledFunction,
	ownerFunction,
} from "./ast/context";
import type { Cursor } from "./ast/cursor";
import { parameterArgument } from "./ast/parameter";
import { argumentMarkdown } from "./functionDoc";

export function zArgumentHover(snapshot: FunctionSnapshot, cursor: Cursor) {
	const target = calledFunction(snapshot, cursor);
	const active = target && argumentAt(cursor) && activeArgument(target, cursor);

	if (target && active) {
		return {
			contents: {
				kind: MarkupKind.Markdown,
				value: argumentMarkdown({
					func: target.info,
					arg: active.argument,
					doc: target.info.documentation,
				}),
			},
		};
	}

	const owner = ownerFunction(snapshot, cursor);
	const argument = owner && parameterArgument(owner, cursor);

	return owner && argument
		? {
				contents: {
					kind: MarkupKind.Markdown,
					value: argumentMarkdown({
						func: owner.info,
						arg: argument,
						doc: owner.info.documentation,
					}),
				},
			}
		: null;
}

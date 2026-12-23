import type { SourceRange } from "../../lexer";
import type { BaseNode } from "../base";
import type { RedirectNode } from "../redirect";

export type OpaqueCommandSyntax = "condition" | "arithmetic";

export type OpaqueCommandNode = BaseNode<"opaqueCommand"> & {
	readonly expression: {
		readonly syntax: OpaqueCommandSyntax;
		readonly open: SourceRange;
		readonly close: SourceRange | null;
	};
	readonly raw: string;
	readonly postBodyRedirects: readonly RedirectNode[];
};

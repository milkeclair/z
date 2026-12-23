import type { SourceRange } from "../../lexer";
import type { BaseNode } from "../base";
import type { ListNode } from "../list";
import type { RedirectNode } from "../redirect";

export type SubshellCommandNode = BaseNode<"subshellCommand"> & {
	readonly parentheses: {
		readonly openParen: SourceRange;
		readonly closeParen: SourceRange | null;
	};
	readonly body: ListNode;
	readonly postBodyRedirects: readonly RedirectNode[];
};

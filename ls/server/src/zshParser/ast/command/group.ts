import type { SourceRange } from "../../lexer";
import type { BaseNode } from "../base";
import type { ListNode } from "../list";
import type { RedirectNode } from "../redirect";
import type { UnknownNode } from "../unknown";

export type GroupCommandNode = BaseNode<"groupCommand"> & {
	readonly block: {
		readonly openBrace: SourceRange;
		readonly closeBrace: SourceRange | null;
		readonly always: AlwaysClauseNode | null;
	};
	readonly body: ListNode;
	readonly postBodyRedirects: readonly RedirectNode[];
};

export type AlwaysClauseNode = BaseNode<"alwaysClause"> & {
	readonly keyword: SourceRange;
	readonly body: GroupCommandNode | UnknownNode;
};

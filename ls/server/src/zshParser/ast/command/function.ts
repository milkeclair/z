import type { SourceRange } from "../../lexer";
import type { BaseNode } from "../base";
import type { DocBlockNode } from "../docBlock";
import type { OptionNode } from "../option";
import type { RedirectNode } from "../redirect";
import type { WordNode } from "../word";
import type { CommandNode } from "./index";

export type FunctionDefinitionForm = "functionKeyword" | "shCompatible";

export type FunctionHeader = {
	readonly form: FunctionDefinitionForm;
	readonly options: readonly OptionNode[];
	readonly names: readonly WordNode[];
	readonly parentheses: {
		readonly open: SourceRange | null;
		readonly close: SourceRange | null;
	};
	readonly leadingDoc: DocBlockNode | null;
};

export type FunctionDefinitionNode = BaseNode<"functionDefinition"> & {
	readonly header: FunctionHeader;
	readonly body: FunctionBodyNode;
	readonly postBodyRedirects: readonly RedirectNode[];
};

export type FunctionBodyNode = CommandNode;

import type { Result } from "../document/type";
import type { CodeSourceMap } from "../embeddedCode/sourceMap";
import type { Func } from "../getFunctions/type";
import type { FunctionDefinitionNode, WordNode } from "../zshParser/ast";

export type FunctionTarget = {
	readonly name: string;
	readonly location: { readonly uri: string; readonly nameNode: WordNode };
	readonly definition: FunctionDefinitionNode;
	readonly info: Func & { documentation: Result };
	readonly source?: CodeSourceMap;
};

export type FunctionTargets = ReadonlyMap<string, readonly FunctionTarget[]>;

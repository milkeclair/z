import type { Result } from "../document/type";

export type FuncArg = {
	readonly position: number;
	readonly name: string;
	readonly annotation: {
		readonly optional: boolean;
		readonly valueType?: "code";
		readonly literalValues?: readonly string[];
	};
	readonly isNamed: boolean;
};

export type Func = {
	readonly documentation?: Result;
	readonly name: string;
	readonly file: string;
	readonly line: number;
	readonly args: readonly FuncArg[];
};

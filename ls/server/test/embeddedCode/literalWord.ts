import { hydrateFile } from "../../src/zshHydrator/fileHydration";
import { findAll } from "../../src/zshParser/ast/traversal/findAll";

export function word(argument: string, prefix = "run ") {
	const content = prefix + argument + "\n";
	const file = hydrateFile({
		sourceFile: "literal.zsh",
		file: "literal.zsh",
		content,
	});

	return {
		content,
		word: findAll({ root: file.syntax.ast, kind: "simpleCommand" })[0]
			.invocation.arguments[0],
	};
}

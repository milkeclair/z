import { documentationOf } from "../../../src/zshHydrator/documentationOf";
import { hydrateFile } from "../../../src/zshHydrator/fileHydration";

export function hydrate(comment: string) {
	const content = comment + "\nhelper() { : }\n";
	const file = hydrateFile({
		sourceFile: "parameters.zsh",
		file: "parameters.zsh",
		content,
	});

	return {
		content,
		file,
		documentation: documentationOf(file.index.functions[0].definition),
	};
}

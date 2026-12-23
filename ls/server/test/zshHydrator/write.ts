import fs from "node:fs";
import path from "node:path";

export function write({
	root,
	file,
	content,
}: {
	readonly root: string;
	readonly file: string;
	readonly content: string;
}) {
	const filename = path.join(root, file);
	fs.mkdirSync(path.dirname(filename), { recursive: true });
	fs.writeFileSync(filename, content);
}

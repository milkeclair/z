import path from "path";

export function isTrackedPath(relative: string): boolean {
	return !relative
		.split(path.sep)
		.some((segment) => segment === ".git" || segment === "node_modules");
}

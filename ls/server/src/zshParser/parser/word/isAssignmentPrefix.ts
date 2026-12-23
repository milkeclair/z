import { readAssignmentSyntax } from "./assignmentPrefix";

export function isAssignmentPrefix(value: string): boolean {
	const syntax = readAssignmentSyntax(value);

	return syntax !== null && syntax.value.start === value.length;
}

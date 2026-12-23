import { type CompletionItem, MarkupKind } from "vscode-languageserver/node";
import type { CodeProgram } from "../embeddedCode";
import type { FunctionSnapshot } from "../refreshFunctions/main";
import { commentMarkdown } from "./hook";
import { targetRange } from "./targetRange";

export function zCompletionResolve({
	result,
	snapshot,
	programs = [],
}: {
	readonly result: CompletionItem;
	readonly snapshot: Pick<FunctionSnapshot, "documents" | "targets">;
	readonly programs?: readonly CodeProgram[];
}): CompletionItem {
	const completionData: unknown = result.data;

	if (
		typeof completionData !== "object" ||
		completionData === null ||
		!("uri" in completionData) ||
		typeof completionData.uri !== "string" ||
		!("name" in completionData) ||
		typeof completionData.name !== "string" ||
		!("offset" in completionData) ||
		typeof completionData.offset !== "number"
	) {
		return result;
	}

	const name = completionData.name;
	const uri = completionData.uri;
	const offset = completionData.offset;
	const local = "local" in completionData && completionData.local === true;
	const candidates = local
		? [
				...(snapshot.documents.get(uri)?.targets?.get(name) ?? []),
				...programs.flatMap((program) => program.scope.targets.get(name) ?? []),
			].filter((target) => target.location.uri === uri)
		: snapshot.targets
				.get(name)
				?.filter((target) => target.location.uri === uri);

	const target =
		candidates?.find(
			(candidate) => targetRange(candidate).start.offset === offset,
		) ?? (local ? undefined : candidates?.[0]);

	if (!target) {
		return result;
	}

	return {
		...result,
		detail: target.info.file + ":" + target.info.line,
		documentation: {
			kind: MarkupKind.Markdown,
			value: commentMarkdown({
				comment: target.info.documentation,
				funcName: target.name,
				args: target.info.args,
			}),
		},
	};
}

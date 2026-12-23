import {
	MarkupKind,
	type ParameterInformation,
	type SignatureHelp,
	type SignatureHelpParams,
	type SignatureInformation,
} from "vscode-languageserver/node";
import type { Result } from "../document/type";
import type { FuncArg } from "../getFunctions/type";
import type { FunctionTarget } from "../refreshFunctions/target";
import { argumentDescription } from "./argumentDescription";
import { argumentDisplay } from "./argumentDisplay";
import { activeArgument } from "./ast/activeArgument";
import { calledFunction } from "./ast/calledFunction";
import { cursorAt } from "./ast/cursor";
import { markdownDocumentation } from "./markdownDocumentation";
import type { LanguageFeatureRequest } from "./type";

function signatureToken(arg: FuncArg): string {
	const token = argumentDisplay(arg);

	return arg.annotation.optional ? "[" + token + "]" : token;
}

function parameterInformation(
	doc: Pick<Result, "parameters">,
	arg: FuncArg,
): ParameterInformation {
	return {
		label: argumentDisplay(arg),
		documentation: markdownDocumentation(
			argumentDescription(doc.parameters, arg),
		),
	};
}

function signatureInformation(
	target: Pick<FunctionTarget, "info">,
	index: number,
): SignatureInformation {
	const func = target.info;

	return {
		label: [func.name, ...func.args.map(signatureToken)].join(" "),
		documentation: {
			kind: MarkupKind.Markdown,
			value: func.documentation.description,
		},
		parameters: func.args.map((arg) =>
			parameterInformation(func.documentation, arg),
		),
		activeParameter: index,
	};
}

export function zSignatureHelp({
	params,
	documents,
	snapshot,
	programs,
}: LanguageFeatureRequest<SignatureHelpParams>): SignatureHelp | null {
	const document = documents.get(params.textDocument.uri);

	if (!document) {
		return null;
	}

	const cursor = cursorAt({
		snapshot,
		document,
		inputOffset: document.offsetAt(params.position),
		programs,
	});

	if (!cursor) {
		return null;
	}

	const target = calledFunction(snapshot, cursor);
	const active = target && activeArgument(target, cursor);

	return target && active
		? {
				signatures: [signatureInformation(target, active.index)],
				activeSignature: 0,
				activeParameter: active.index,
			}
		: null;
}

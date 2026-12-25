import type { FunctionArgument } from '../refreshFunctions/functionInfo';
import type { FunctionTarget } from '../refreshFunctions/target';
import {
  MarkupKind,
  type ParameterInformation,
  type SignatureHelp,
  type SignatureHelpParams,
  type SignatureInformation,
} from '../vscode_type';
import { activeArgument, calledFunction } from './ast/context';
import { cursorAt } from './ast/cursor';
import { argumentDisplay, markdownDocumentation } from './functionDoc';
import type { LanguageFeatureRequest } from './type';

function signatureToken(arg: FunctionArgument): string {
  const token = argumentDisplay(arg);

  return arg.optional ? `[${token}]` : token;
}

function parameterInformation(arg: FunctionArgument): ParameterInformation {
  return {
    label: argumentDisplay(arg),
    documentation: markdownDocumentation(arg.description),
  };
}

function signatureInformation(target: FunctionTarget, index: number): SignatureInformation {
  const func = target.info;

  return {
    label: [target.name, ...func.args.map(signatureToken)].join(' '),
    documentation: { kind: MarkupKind.Markdown, value: func.documentation.description },
    parameters: func.args.map(parameterInformation),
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

  const cursor = cursorAt(snapshot, document, document.offsetAt(params.position), programs);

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

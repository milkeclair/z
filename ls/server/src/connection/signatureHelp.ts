import {
  MarkupKind,
  type ParameterInformation,
  type SignatureHelp,
  type SignatureHelpParams,
  type SignatureInformation,
} from 'vscode-languageserver/node';
import type { FunctionTarget } from '../refreshFunctions/target';
import type { FunctionParameter } from '../zshHydrator';
import { CallArgument } from './ast/callArgument';
import { callAt } from './ast/callAt';
import { cursorAt } from './ast/cursor';
import { calledFunction } from './ast/functionContext';
import { lookupLocation } from './ast/lookupLocation';
import { argumentDisplay, markdownDocumentation } from './functionDoc';
import type { LanguageFeatureRequest } from './type';

function signatureToken(arg: FunctionParameter): string {
  const token = argumentDisplay(arg);

  return arg.optional ? `[${token}]` : token;
}

function parameterInformation(arg: FunctionParameter): ParameterInformation {
  return {
    label: argumentDisplay(arg),
    documentation: markdownDocumentation(arg.description),
  };
}

function signatureInformation(
  target: Pick<FunctionTarget, 'name' | 'info'>,
  index: number,
): SignatureInformation {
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

  const cursor = cursorAt({
    documents: snapshot.documents,
    document,
    offset: document.offsetAt(params.position),
    programs,
  });

  if (!cursor) {
    return null;
  }

  const command = callAt(cursor.syntax.path);

  if (!command) {
    return null;
  }

  const target = calledFunction({
    projectTargets: snapshot.targets,
    syntax: command.syntax,
    location: lookupLocation(cursor),
  });
  const active =
    target && CallArgument.active(target.info.args, CallArgument.siteAt(command, cursor.offset));

  return target && active
    ? {
        signatures: [signatureInformation(target, active.index)],
        activeSignature: 0,
        activeParameter: active.index,
      }
    : null;
}

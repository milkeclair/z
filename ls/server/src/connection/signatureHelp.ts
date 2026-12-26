import type {
  ParameterInformation,
  SignatureHelp,
  SignatureHelpParams,
  SignatureInformation,
} from 'vscode-languageserver/node';
import { calledFunction } from '../functionResolution/calledFunction';
import { markdownContent } from '../protocol/markdown';
import type { FunctionTarget } from '../refreshFunctions/target';
import { CallArgument } from './ast/callArgument';
import { callAt } from './ast/callAt';
import { cursorAt } from './ast/cursor';
import { lookupLocation } from './ast/lookupLocation';
import { parameterLabel } from './parameterLabel';
import type { LanguageFeatureRequest } from './type';

function signatureInformation(
  target: Pick<FunctionTarget, 'name' | 'info'>,
  index: number,
): SignatureInformation {
  const func = target.info;
  const tokens = [target.name];
  const parameters: ParameterInformation[] = [];

  for (const parameter of func.args) {
    const label = parameterLabel(parameter, 'call');
    tokens.push(parameter.optional ? `[${label}]` : label);
    parameters.push({ label, documentation: markdownContent(parameter.description) });
  }

  return {
    label: tokens.join(' '),
    documentation: markdownContent(func.documentation.description),
    parameters,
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

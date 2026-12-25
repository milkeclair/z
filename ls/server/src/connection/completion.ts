import {
  type CompletionItem,
  CompletionItemKind,
  type CompletionParams,
} from 'vscode-languageserver/node';
import { codeEditPlan } from '../embeddedSource/edit';
import { candidateNames } from '../functionResolution/names';
import { resolveFunction } from '../functionResolution/resolve';
import type { LookupLocation } from '../functionResolution/scope';
import { protocolRange } from '../protocol/range';
import { type FunctionTarget, type FunctionTargets, targetRange } from '../refreshFunctions/target';
import type { SourceRange } from '../zshParser/source/location';
import { cursorAt } from './ast/cursor';
import { lookupLocation } from './ast/lookupLocation';
import { commandInsertion } from './ast/word';
import { completionAtCursor } from './completionContext';
import type { CompletionReference, LanguageFeatureRequest } from './type';

type CompletionEdit = {
  readonly range: SourceRange;
  readonly insert: (text: string) => string;
};

type ResolvedCandidate = {
  readonly name: string;
  readonly target: FunctionTarget;
  readonly isLocal: boolean;
};

/** 補完の表示条件に合う名前を、その位置で参照される定義へ解決する。 */
function* completionTargets({
  projectTargets,
  location,
  prefix,
  shouldShowPrivateFunctions,
}: {
  readonly projectTargets: FunctionTargets;
  readonly location: LookupLocation;
  readonly prefix: string;
  readonly shouldShowPrivateFunctions: boolean;
}): Generator<ResolvedCandidate> {
  const names = candidateNames(projectTargets, {
    scope: location.scope,
    documentTargets: location.documentTargets,
  });

  for (const name of names) {
    if (!name.startsWith(prefix) || (!shouldShowPrivateFunctions && /(^|\.)_/.test(name))) {
      continue;
    }

    const target = resolveFunction({ projectTargets, name, location });

    if (target) {
      yield {
        name,
        target,
        isLocal: Boolean(
          target.location.source || location.documentTargets?.get(name)?.includes(target),
        ),
      };
    }
  }
}

/** 解決済みの定義と共通の編集計画をLSPの補完候補へ変換する。 */
function completionItem(
  { name, target, isLocal }: ResolvedCandidate,
  edit: CompletionEdit,
): CompletionItem {
  return {
    label: name,
    kind: CompletionItemKind.Function,
    data: {
      uri: target.location.uri,
      name,
      offset: targetRange(target).start.offset,
      ...(isLocal ? { local: true } : {}),
    } satisfies CompletionReference,
    textEdit: { range: protocolRange(edit.range), newText: edit.insert(commandInsertion(name)) },
  };
}

export function zCompletion({
  params,
  documents,
  snapshot,
  showPrivateFunctions,
  programs,
}: LanguageFeatureRequest<CompletionParams> & {
  readonly showPrivateFunctions: boolean;
}): CompletionItem[] | null {
  const document = documents.get(params.textDocument.uri);

  if (!document) {
    return null;
  }

  const requestOffset = document.offsetAt(params.position);
  const cursor = cursorAt({
    documents: snapshot.documents,
    document,
    offset: requestOffset,
    programs,
  });

  if (!cursor) {
    return [];
  }

  const completion = completionAtCursor(cursor, params.position);

  if (!completion) {
    return [];
  }

  const { prefix, range } = completion;
  const location = lookupLocation(cursor);
  const edit = cursor.program
    ? codeEditPlan(cursor.program.embedding, range)
    : { range, insert: (text: string) => text };

  if (
    edit.range.start.line !== edit.range.end.line ||
    edit.range.start.offset > requestOffset ||
    edit.range.end.offset < requestOffset
  ) {
    return [];
  }

  return Array.from(
    completionTargets({
      projectTargets: snapshot.targets,
      location,
      prefix,
      shouldShowPrivateFunctions: showPrivateFunctions,
    }),
    (candidate) => completionItem(candidate, edit),
  );
}

import { DiagnosticSeverity } from 'vscode-languageserver/node';
import type { CallScope, TargetResolver } from '../functionResolution/resolveDefinition';
import { protocolRange } from '../protocol/range';
import { commandDispatch } from '../shellSemantics/commandDispatch';
import type { FunctionDefinitionNode, SimpleCommandNode, WordNode } from '../zshParser/ast';
import type { SourceRange } from '../zshParser/source/location';
import type { CallSource } from './callSource';
import { classArgumentIssue } from './classArgument';
import { type ClassCommandTarget, ClassMembers } from './classes';
import type { IgnoreControls } from './controls';
import { type ClassReferenceIssue, Ownership } from './ownership';
import { Self } from './self';
import type { Diagnostics } from './type';
import { uncertainWord } from './uncertainWord';

export type { ClassCommandTarget } from './classes';

type CallIssue =
  ClassReferenceIssue | { readonly code: 'undefined-command'; readonly message: string };
function report(
  command: SimpleCommandNode,
  issue: CallIssue,
  options: {
    readonly ignores?: IgnoreControls;
    readonly mapRange?: (range: SourceRange) => SourceRange;
  },
) {
  const range = command.syntax.commandName?.word.range ?? command.range;

  if (options.ignores?.matches(range.start.line, issue.code)) {
    return [];
  }

  return [
    {
      ...issue,
      severity: DiagnosticSeverity.Error,
      source: 'z-ls',
      range: protocolRange(options.mapRange?.(range) ?? range),
    },
  ];
}

export function createClassAnalysis({
  source,
  resolve,
  incomplete,
  scopes,
}: {
  readonly source: CallSource;
  readonly resolve: TargetResolver;
  readonly incomplete: boolean;
  readonly scopes: readonly CallScope[];
}) {
  const { file, context } = source;
  const isUncertain = (word: WordNode) => uncertainWord(word, context);
  const ownership = Ownership.analyze(
    file,
    incomplete ? [] : source.calls,
    (name, offset) => resolve(name, offset) ?? null,
    isUncertain,
  );
  const member = (command: SimpleCommandNode) =>
    resolveMember(command, { source, ownership, scopes });

  function argument(command: SimpleCommandNode, target: FunctionDefinitionNode) {
    return incomplete
      ? null
      : classArgumentIssue({ command, target, file, ownership, scopes, isUncertain });
  }

  return { member, report, diagnostics: argumentDiagnostics(argument) };
}

function resolveMember(
  command: SimpleCommandNode,
  {
    source,
    ownership,
    scopes,
  }: {
    readonly source: CallSource;
    readonly ownership: ReturnType<typeof Ownership.analyze>;
    readonly scopes: readonly CallScope[];
  },
): ClassCommandTarget | CallIssue | null {
  const { file, context } = source;
  const word = command.syntax.commandName?.word;

  if (!word || commandDispatch(command.syntax.precommandModifiers).mode !== 'default') {
    return null;
  }

  const issue = Ownership.operationIssue(file, command, ownership);

  if (issue) {
    return issue;
  }

  const reference = ClassMembers.reference(word);

  if (!reference) {
    return null;
  }

  const result =
    ClassMembers.resolve(file, word, reference, context.classFiles ?? [], ownership) ??
    (reference.binding === 'self' ? Self.resolve(file, word, reference.member, scopes) : null);

  if (!result || 'code' in result) {
    return result;
  }

  return (
    result.target ?? {
      code: 'undefined-command',
      message: result.name + ' is not defined in class ' + result.definition.name + '.',
    }
  );
}

function argumentDiagnostics(
  argument: (
    command: SimpleCommandNode,
    target: FunctionDefinitionNode,
  ) => ClassReferenceIssue | null,
) {
  return function diagnostics(
    command: SimpleCommandNode,
    resolved: {
      readonly target: FunctionDefinitionNode | null;
      readonly diagnostics: readonly Diagnostics[];
    },
    options: Parameters<typeof report>[2],
  ) {
    const issue = resolved.target && argument(command, resolved.target);

    if (!issue) {
      return resolved.diagnostics;
    }

    const reported = report(command, issue, options);

    return reported.length ? reported : resolved.diagnostics;
  };
}

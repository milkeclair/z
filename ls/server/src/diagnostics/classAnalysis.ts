import { DiagnosticSeverity } from 'vscode-languageserver/node';
import type { CallScope, TargetResolver } from '../functionResolution/resolveDefinition';
import { protocolRange } from '../protocol/range';
import { commandDispatch } from '../shellSemantics/commandDispatch';
import type { FunctionDefinitionNode, SimpleCommandNode, WordNode } from '../zshParser/ast';
import type { SourceRange } from '../zshParser/source/location';
import type { CallSource } from './callSource';
import { classArgumentIssue } from './classArgument';
import { resolveInstanceCommand } from './classes';
import { classMemberReference } from './classMemberReference';
import type { IgnoreControls } from './controls';
import type { ClassCommandTarget } from './memberTarget';
import type { ClassReferenceIssue } from './moveTypes';
import { classOwnership } from './ownership';
import { ownershipOperationIssue } from './ownershipOperationIssue';
import { resolveSelfCommand } from './self';
import type { Diagnostics } from './type';
import { uncertainWord } from './uncertainWord';

type CallIssue =
  ClassReferenceIssue | { readonly code: 'undefined-command'; readonly message: string };

function report({
  command,
  issue,
  options,
}: {
  readonly command: SimpleCommandNode;
  readonly issue: CallIssue;
  readonly options: {
    readonly ignores?: IgnoreControls;
    readonly mapRange?: (range: SourceRange) => SourceRange;
  };
}) {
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
  const ownership = classOwnership({
    file,
    commands: incomplete ? [] : source.calls,
    resolve: (name, offset) => resolve(name, offset) ?? null,
    isUncertain,
  });
  const member = (command: SimpleCommandNode) =>
    resolveMember(command, { source, ownership, scopes });

  function argument(command: SimpleCommandNode, target: FunctionDefinitionNode) {
    return incomplete
      ? null
      : classArgumentIssue({ call: { command, target }, file, ownership, scopes, isUncertain });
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
    readonly ownership: ReturnType<typeof classOwnership>;
    readonly scopes: readonly CallScope[];
  },
): ClassCommandTarget | CallIssue | null {
  const { file, context } = source;
  const word = command.syntax.commandName?.word;

  if (!word || commandDispatch(command.syntax.precommandModifiers).mode !== 'default') {
    return null;
  }

  const issue = ownershipOperationIssue({ file, command, ownership });

  if (issue) {
    return issue;
  }

  const reference = classMemberReference(word);

  if (!reference) {
    return null;
  }

  const result =
    resolveInstanceCommand({ file, word, reference, files: context.classFiles ?? [], ownership }) ??
    (reference.binding === 'self'
      ? resolveSelfCommand({ file, word, name: reference.member, scopes })
      : null);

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
  return function diagnostics({
    command,
    resolved,
    options,
  }: {
    readonly command: SimpleCommandNode;
    readonly resolved: {
      readonly target: FunctionDefinitionNode | null;
      readonly diagnostics: readonly Diagnostics[];
    };
    readonly options: Parameters<typeof report>[0]['options'];
  }) {
    const issue = resolved.target && argument(command, resolved.target);

    if (!issue) {
      return resolved.diagnostics;
    }

    const reported = report({ command, issue, options });

    return reported.length ? reported : resolved.diagnostics;
  };
}

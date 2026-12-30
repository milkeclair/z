import { castDraft } from 'immer';
import { produce } from '../../util/produce';
import { attributeArguments } from './attribute';
import { attributeValueRange } from './attributeValueRange';
import type { ClassAttribute, ClassMethod, HydratedClassCommand } from './types';

export type MemberGroup = {
  readonly attributes: readonly ClassAttribute[];
  readonly methods: readonly ClassMethod[];
};

type LocatedMember = {
  readonly classOffset: number;
  readonly member: ClassAttribute | ClassMethod;
};

/** 本体や値をコピーせず、最終AST内のメンバーの構文ノードを保持する。 */
function memberFromCommand(command: HydratedClassCommand): LocatedMember | null {
  const information = command.hydration;
  const [nameNode] = command.syntax.arguments;

  if (!nameNode) {
    return null;
  }

  const base = { name: information.name, source: { declaration: command, nameNode } };

  switch (information.kind) {
    case 'classAttribute': {
      const attribute = attributeArguments(command);

      if (!attribute) {
        return null;
      }

      return {
        classOffset: information.classOffset,
        member: {
          name: information.name,
          declaration: command,
          nameNode: attribute.nameNode,
          kind: 'classAttribute',
          defaultValue: attribute.defaultValue,
          defaultValueRange: attributeValueRange(attribute.defaultValue),
        },
      };
    }
    case 'classMethod':
      if (information.body.kind === 'inline') {
        const offset = information.body.range.start.offset;
        const value = command.syntax.arguments.find((word) => word.range.start.offset === offset);

        if (!value) {
          return null;
        }

        return {
          classOffset: information.classOffset,
          member: {
            ...base,
            kind: 'classMethod',
            access: information.access,
            body: { kind: 'inline', value },
          },
        };
      }

      return {
        classOffset: information.classOffset,
        member: {
          ...base,
          kind: 'classMethod',
          access: information.access,
          body: information.body,
        },
      };
    default:
      return null;
  }
}

/** 入力コマンドと既存の索引を変えず、新しいメンバーの組を構築する。 */
export function membersFromCommands(
  commands: readonly HydratedClassCommand[],
): ReadonlyMap<number, MemberGroup> {
  return produce(new Map<number, MemberGroup>(), (draft) => {
    for (const command of commands) {
      const located = memberFromCommand(command);

      if (!located) {
        continue;
      }

      const group = draft.get(located.classOffset) ?? { attributes: [], methods: [] };

      if (located.member.kind === 'classAttribute') {
        group.attributes.push(castDraft(located.member));
      } else {
        group.methods.push(castDraft(located.member));
      }

      draft.set(located.classOffset, group);
    }
  });
}

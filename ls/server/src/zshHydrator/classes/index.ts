import type { FileNode } from '../../zshParser/ast';
import { mapAst } from '../../zshParser/astTraversal/map';
import type { HydrationOptions } from '../directive';
import { classInformationOf } from './classInformationOf';
import { collectClassInformation } from './collect';
import type { HydratedClassCommand } from './types';

/** 通常の構文種別・トークン・範囲を保ったまま、クラスの意味情報を付加する。 */
export function hydrateClasses({
  ast,
  source,
  options = {},
}: {
  readonly ast: FileNode;
  readonly source: string;
  readonly options?: HydrationOptions;
}): FileNode {
  const information = collectClassInformation({ ast, source, options });

  if (information.size === 0) {
    return ast;
  }

  return mapAst(ast, {
    transform: {
      simpleCommand: (node) => {
        const value = information.get(node.range.start.offset);

        if (value) {
          const hydrated: HydratedClassCommand = { ...node, hydration: value };

          return hydrated;
        }

        if ('hydration' in node && classInformationOf(node)) {
          const { hydration: _hydration, ...syntax } = node;

          return syntax;
        }

        return node;
      },
    },
  });
}

import { pathToFileURL } from 'node:url';
import { literalWord } from '../shellSemantics/literalWord';
import type { FunctionDocumentation, FunctionParameter } from '../zshHydrator/contracts';
import { documentationOf } from '../zshHydrator/documentationOf';
import type { ZshFileHydration } from '../zshHydrator/fileHydration';
import type { FunctionDocumentationView, FunctionInfo } from './functionInfo';
import type { FunctionTarget, FunctionTargets } from './target';

/** 情報を付加した1ファイルから、静的な関数名と表示用の情報を持つ定義への参照を取り出す。 */
export function projectFileFunctions(
  file: Pick<ZshFileHydration, 'sourceFile' | 'file' | 'indexes'>,
): FunctionTargets {
  const location = { uri: pathToFileURL(file.sourceFile).href, displayPath: file.file };
  const targets = new Map<string, FunctionTarget[]>();

  for (const definition of file.indexes.definitions) {
    const names = definition.syntax.header.names.flatMap((word) => {
      const name = literalWord(word);

      return name ? [{ name, word }] : [];
    });

    if (!names.length) {
      continue;
    }

    const info = displayFunction(documentationOf(definition));

    for (const { name, word } of names) {
      const target: FunctionTarget = {
        name,
        location: { ...location, range: word.range },
        definition,
        nameNode: word,
        info,
      };
      const group = targets.get(name);

      if (group) {
        group.push(target);
      } else {
        targets.set(name, [target]);
      }
    }
  }

  return targets;
}

/** 位置引数は番号順、同じ番号・残り・名前付き引数は従来の文書の逆順で表示する。 */
function displayFunction(
  documentation: Pick<FunctionDocumentation, 'parameters' | 'sections'> | null,
): FunctionInfo {
  const positional: Extract<FunctionParameter, { readonly kind: 'positional' }>[] = [];
  const rest: FunctionParameter[] = [];
  const named: FunctionParameter[] = [];

  for (const { parameter } of (documentation?.parameters ?? []).toReversed()) {
    switch (parameter.kind) {
      case 'positional':
        positional.push(parameter);
        break;
      case 'rest':
        rest.push(parameter);
        break;
      case 'named':
        named.push(parameter);
        break;
    }
  }

  return {
    args: [
      ...positional.toSorted((left, right) => left.position - right.position),
      ...rest,
      ...named,
    ],
    documentation: displayDocumentation(documentation?.sections),
  };
}

function displayDocumentation(
  sections: FunctionDocumentation['sections'] | undefined,
): FunctionDocumentationView {
  return {
    description:
      sections?.description
        .map((line) => line.text)
        .join('\n')
        .trim() ?? '',
    reply: sections?.reply?.text ?? '',
    return: sections?.returns?.text ?? '',
    example: sections?.examples.map((example) => example.text).join('\n\n') ?? '',
  };
}

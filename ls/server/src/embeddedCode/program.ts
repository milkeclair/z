import type { EmbeddedSource } from '../embeddedSource/embedding';
import { type CodeSourceMap, codeRange, createCodeSourceMap } from '../embeddedSource/sourceMap';
import { textLineStarts } from '../embeddedSource/textCoordinates';
import type { FunctionScope } from '../functionResolution/scope';
import { projectFileFunctions } from '../refreshFunctions/projectFileFunctions';
import type { FunctionTargets } from '../refreshFunctions/target';
import type { ZshFileHydration } from '../zshHydrator';
import { createZshFileHydration } from '../zshHydrator';
import type { CodeArgument } from './arguments';

export type CodeProgram = {
  readonly document: {
    readonly root: ZshFileHydration;
    readonly parsed: ZshFileHydration;
  };
  readonly embedding: EmbeddedSource;
  readonly scope: FunctionScope;
  readonly complete: boolean;
  readonly depth: number;
};

/** 内側の定義を公開索引へ加えず、表示位置だけを元のファイルへ対応付ける。 */
function programTargets(
  file: ZshFileHydration,
  { sourceMap, displayPath }: { readonly sourceMap: CodeSourceMap; readonly displayPath: string },
): FunctionTargets {
  return new Map(
    [...projectFileFunctions(file)].map(([key, targets]) => [
      key,
      targets.map((target) => ({
        ...target,
        location: {
          ...target.location,
          displayPath,
          isEmbedded: true,
          range: codeRange(sourceMap, target.nameNode.range),
        },
      })),
    ]),
  );
}

/** 復号したコードを独立して解析し、親コードと元文書への位置対応を作る。 */
export function createCodeProgram({
  root,
  parentProgram,
  argument,
}: {
  readonly root: ZshFileHydration;
  readonly parentProgram?: CodeProgram;
  readonly argument: Extract<CodeArgument, { kind: 'code' }>;
}): CodeProgram {
  const parentFile = parentProgram?.document.parsed ?? root;
  const sourceMap = parentProgram?.embedding.positions.root;
  const source = createCodeSourceMap({
    word: argument.word,
    literal: argument.source,
    parent: sourceMap,
  });
  const localSource = sourceMap
    ? createCodeSourceMap({ word: argument.word, literal: argument.source })
    : source;
  const child = createZshFileHydration({
    sourceFile: root.sourceFile,
    file: `${parentFile.file}#code:${argument.word.range.start.offset}`,
    content: argument.source.text,
  });

  return {
    document: { root, parsed: child },
    embedding: {
      word: argument.word,
      decoded: {
        literal: argument.source,
        prefix: argument.prefix,
        lineStarts: textLineStarts(argument.source.text),
      },
      positions: { root: source, local: localSource },
      parent: parentProgram?.embedding,
    },
    scope: {
      targets: programTargets(child, { sourceMap: source, displayPath: root.file }),
      offsetInParent: argument.word.range.start.offset,
      parent: parentProgram?.scope,
    },
    complete: (parentProgram?.complete ?? true) && !argument.source.unterminated,
    depth: (parentProgram?.depth ?? 0) + 1,
  };
}

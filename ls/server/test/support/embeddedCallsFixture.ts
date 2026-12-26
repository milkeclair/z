import { hydrateFixture } from './hydrateFixture';
import { isolatedResolutionContext } from './isolatedResolutionContext';

/** トップレベルに並べたコード呼び出しを、診断用のAST全走査と独立した入力として用意する。 */
export function embeddedCallsFixture(content: string, filename: string) {
  const sourceText = `# $1 [code]: commands\nrun_code() { : }\n${content}`;
  const file = hydrateFixture({ file: filename, content: sourceText });
  const calls = file.analysis.ast.syntax.body.items.slice(1).map(({ sublist }) => {
    const command = sublist.kind === 'sublist' ? sublist.first.first : null;

    if (command?.kind !== 'simpleCommand' || command.syntax.commandName?.word.raw !== 'run_code') {
      throw new Error('run_code call required');
    }

    return command;
  });

  return {
    sourceText,
    project: { files: new Map(), targets: new Map() },
    source: { file, calls, context: isolatedResolutionContext() },
  };
}

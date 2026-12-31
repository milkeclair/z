import { hydrateFixture } from '../support/hydrateFixture';

/** 関数文書・例の中の制御コメント・実コメントが共存する解析入力。 */
export function documentedFile() {
  return hydrateFixture({
    sourceFile: '/project/sample.zsh',
    file: 'sample.zsh',
    content: [
      '# helper description',
      '# $1: file path',
      '# $verbose?: verbose mode',
      '# $@: remaining arguments',
      '# REPLY: result',
      '# return: 0|1',
      '# example:',
      '#  helper x',
      '# $2: example only',
      '# zls: ignore example',
      'helper() { echo "$1" }',
      '# zls: ignore real',
      'if true; then other() { : }; fi',
      '',
    ].join('\n'),
  });
}

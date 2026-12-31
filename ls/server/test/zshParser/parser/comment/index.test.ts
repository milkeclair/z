import { describe, expect, test } from 'vitest';
import { Lexer } from '../../../../src/zshParser/lexer';
import { createCommentContext } from '../../../../src/zshParser/parser/comment';

describe('createCommentContext', () => {
  describe('既存コメントと追加コメントを統合する場合', () => {
    test('既存ノードを保持したまま原文順に並べる', () => {
      const { tokens } = Lexer.tokenize('# first\n# middle\n# last\n');
      const { comments } = createCommentContext(tokens);
      const middle = tokens[2];

      expect(middle).toMatchObject({ kind: 'comment', value: '# middle' });
      const previous = createCommentContext([middle]);
      const result = createCommentContext([comments[2], comments[0], comments[1]], previous);

      expect(result.comments).toMatchObject([
        { text: '# first' },
        { text: '# middle' },
        { text: '# last' },
      ]);
      expect(result.comments[1]).toBe(previous.comments[0]);
      expect(result.byOffset.get(previous.comments[0].range.start.offset)).toBe(
        previous.comments[0],
      );
    });

    test('同じ位置の追加候補が複数あれば最後のノードを使う', () => {
      const { tokens } = Lexer.tokenize('# first\n');
      const { comments } = createCommentContext(tokens);
      const previous = createCommentContext([]);
      const replacement = { ...comments[0], text: '# replacement' };
      const result = createCommentContext([comments[0], replacement], previous);

      expect(result.comments).toEqual([replacement]);
      expect(result.comments[0]).toBe(replacement);
    });
  });
});

describe('createCommentContext', () => {
  describe('既知のコメントだけを読み取る場合', () => {
    test('既存の索引をそのまま返す', () => {
      const { tokens } = Lexer.tokenize('# doc\necho hi # inline\n');
      const previous = createCommentContext(tokens);

      expect(createCommentContext(tokens, previous)).toBe(previous);
    });
  });
});

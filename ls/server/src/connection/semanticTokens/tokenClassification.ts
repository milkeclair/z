import type { Token } from '../../zshParser/lexer';
import { priorities } from './priorities';
import type { Classified } from './types';

const keywords: ReadonlySet<string> = new Set([
  'if',
  'then',
  'else',
  'elif',
  'fi',
  'for',
  'select',
  'foreach',
  'repeat',
  'while',
  'until',
  'do',
  'done',
  'case',
  'in',
  'esac',
  'function',
  'time',
  'coproc',
  'end',
]);

/** ASTの単語に含まれない字句上の構文要素を分類する。 */
export function classifyToken(token: Token, coveredEnd: number): Classified | null {
  if (token.kind === 'operator' || token.kind === 'comment') {
    return { range: token.range, type: token.kind, priority: priorities[token.kind] };
  }

  if (
    token.kind === 'word' &&
    token.quoteKind === 'none' &&
    keywords.has(token.value) &&
    coveredEnd < token.range.end.offset
  ) {
    return { range: token.range, type: 'keyword', priority: priorities.keyword };
  }

  return null;
}

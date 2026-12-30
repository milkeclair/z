import type { FunctionDefinitionNode } from '../../zshParser/ast';
import type { DefinitionScope } from './types';

/** 以前のASTを付加情報に保持しないよう、所有関係を位置で記録する。 */
export function scopeLocation(scope: FunctionDefinitionNode | undefined): DefinitionScope {
  return scope ? { kind: 'function', offset: scope.range.start.offset } : { kind: 'file' };
}

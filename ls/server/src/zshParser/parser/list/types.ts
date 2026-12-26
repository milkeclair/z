import type { ListNode } from '../../ast';
import type { Token } from '../../lexer';
import type { NodeResult, ParseState } from '../state/types';

export type ListEnd = (token: Token) => boolean;

export type ParseList = (listStart: ParseState, isEnd: ListEnd) => NodeResult<ListNode>;

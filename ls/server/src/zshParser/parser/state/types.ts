import type { Token } from '../../lexer';
import type { TokenTextIndex } from '../../source/tokenTextIndex';
import type { CommentContext } from '../comment';
import type { ParserDiagnostic } from '../diagnostic';
import type { HereDocumentIndex } from './hereDocuments';
import type { NestingState } from './nesting';

export type ParseOptions = {
  readonly sourceFile?: string;
  readonly path?: string;
  readonly nesting?: NestingState;
};

export type ParseStateOptions = ParseOptions & {
  readonly comments?: CommentContext;
};

type ParseSource = {
  readonly tokens: readonly Token[];
  readonly sourceFile: string;
  readonly eof: Token;
  readonly hereDocuments: HereDocumentIndex;
  readonly tokenText: TokenTextIndex;
};

type ParseObservations = {
  readonly comments: CommentContext;
  readonly diagnostics: readonly ParserDiagnostic[];
};

export type ParseState = {
  readonly source: ParseSource;
  readonly index: number;
  readonly nesting: NestingState;
  readonly stopped: boolean;
  readonly observations: ParseObservations;
};

export type NodeResult<Node> = {
  readonly node: Node;
  readonly state: ParseState;
};

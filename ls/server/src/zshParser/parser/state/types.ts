import type { Token } from '../../lexer';
import type { TokenTextIndex } from '../../source/tokenTextIndex';
import type { CommentContext } from '../comment';
import type { DiagnosticLog } from '../diagnostic';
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
  readonly diagnostics: DiagnosticLog;
};

export type ParseState = {
  readonly source: ParseSource;
  readonly index: number;
  readonly nesting: NestingState;
  readonly stopped: boolean;
  readonly observations: ParseObservations;
};

/** 読み取りを開始する状態と、その構文の解析に必要な依存。 */
export type ReadInput<Context extends object> = Context & {
  readonly startState: ParseState;
};

/** 読み取った値と、その直後から解析を続ける状態。 */
export type ReadTransition<Output extends object> = Output & {
  readonly nextState: ParseState;
};

export type NodeResult<Node> = ReadTransition<{ readonly node: Node }>;

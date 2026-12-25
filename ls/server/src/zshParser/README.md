# 汎用Zsh Parser

Lexer、Parser、ASTのユーティリティは、Language Serverの接続から独立してシェル構文を提供します。ASTはreadonlyなレコードと、表現するノードから導いた識別可能なunion型を使います。

## ソースの解析

```ts
import { Lexer } from './lexer';
import { Parser } from './parser';
import { findAll } from './astTraversal/findAll';
import { createQueryContext, locate } from './astTraversal/query';

const source = 'if ready; then helper() { print "$1" }; fi\n';
const lexed = Lexer.tokenize(source, { sourceFile: 'example.zsh' });
const parsed = Parser.parse(lexed.tokens, { path: 'example.zsh' });

const functions = findAll(parsed.ast, 'functionDefinition');
const names = functions.flatMap((node) => node.syntax.header.names.map((name) => name.raw));
// names: ['helper']

const query = createQueryContext(parsed.ast);
const location = locate(query, source.indexOf('helper'));
```

LexerとParserの診断は別々に返します。未完成の入力に対しても、部分的なノードと診断を保持します。

## 構文とソース位置

主な階層はFile → List → ListItem → Sublist → Pipeline → Commandです。If・loop・caseコマンドは条件・単語・分岐・本体を公開し、コマンド置換とプロセス置換は解析済みのList本体を公開します。条件と算術式は式の文字列と範囲を入れ物として保持し、ヒアドキュメントは元の本体、終端の名前と本文の解釈方法を表すheader、終了範囲をリダイレクト上に保持します。

ソース範囲の終端はその位置を含まず、オフセットと列はUTF-16単位です。トークンは解析結果のトークン表に保持し、ParserモジュールのtokenAtOffsetまたはtokensInRangeで取得します。元の文字列と単語のpartsは、ソースの記述を保ちます。単語の引用有無は`quoteKind !== 'none'`から判断し、引用有無のフラグを別に保持しません。ヒアドキュメントの本文展開を制御する引用情報は別に保持します。

単純コマンドは`syntax`に修飾子、代入、名前、引数、リダイレクトを保持します。関数定義では`syntax.header`が宣言の形式・名前・括弧を持ち、`syntax.body`が本体を保持します。sourceや宣言の分類は追加のsemantic情報であり、そこから構文ノードへの参照を共有する場合があります。

for・select・foreachの`header`は変数と列挙値を持つ形式と、算術式を持つ形式を区別します。列挙値の省略（null）と空の列挙値（空配列）は区別して保持します。repeatは別に回数と本体を保持します。

## 探索と変換

- `astTraversal/childNodes.ts`のsyntaxChildrenとforEachChildは、直接所有する構文上の子ノードを列挙します。
- walkとfindAllは既定でその子ノードを辿ります。
- includeRelatedを指定すると、コメント索引、先行するドキュメントブロック、semantic参照も辿ります。共有オブジェクトを訪問するのは1回です。
- createQueryContextとlocateは、構文上の経路とコメント・ドキュメントの所有関係を区別します。先行コメントは関数の構文範囲より前に存在できます。
- mapAstは変更された経路を新しい値で再構築し、共有参照を保ちます。返されたASTには新しい検索コンテキストを作成してください。

walkのvisitorは、部分木を省略する'skip'、探索を終了する'stop'を返せます。深いASTの探索・変換・位置検索は明示的なフレームを使います。Parserの入れ子には上限があり、部分ASTとprocessing-limit診断を返します。コマンド・引数・パイプラインの横方向の列は反復処理します。

公開する探索・変換の入口は`astTraversal/childNodes.ts`、`findAll.ts`、`fold.ts`、`walk.ts`、`query.ts`、`map.ts`です。内部の遅延カーソルを別の利用側へ公開しません。ソース位置の型と原文から範囲を計算する操作は`source/location.ts`と`source/rangeWithinText.ts`を公開契約とします。formeのmodules.publicにもこの入口を記述します。

## 実装の配置

- `lexer`: カーソル、区切りの探索、トークンの読み取り。
- `parser/list`・`listItem`・`sublist`・`pipeline`: コマンド列の各段階。
- `parser/command`: 単純コマンド、関数定義、複合コマンド、詳細を保持しない式。
- `parser/word`: 単語の断片、引用、展開。
- `ast/command`・`ast/word`: それぞれのノードの型。
- `ast/file.ts`と`ast/sequence`: ファイルとコマンド列の型。`ast/common`と`ast/documentation`は構文全体の共通契約と関連コメントを扱います。

AST上の親子関係と実装ディレクトリの深さを分け、コマンドの処理からParserの共通状態やASTの型を短いパスで参照できる構成にしています。利用側は`lexer`・`parser`・`ast`の型契約と、`astTraversal`の探索・変換操作を利用します。

`astTraversal`では、`children.ts`が内部の構文/関連辺、`childNodes.ts`が直接の子ノードを利用するための公開操作、`fold.ts`が反復探索の実装、`walk.ts`と`findAll.ts`が各操作、`query.ts`が位置検索、`map.ts`が変換を担当します。`parser/command/compound`は条件分岐・case・反復の読取りを分け、共通の終端と回復はエントリ側で扱います。

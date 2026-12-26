# z-lsの開発

## 開発環境

Node.js 24と、PATHから起動できるZshを用意します。このディレクトリで次を実行します。

```sh
npm ci
npm test -- --maxWorkers=2
```

`npm test`はformeによる書式・静的検査、clientとserverのビルド、テストの型検査、Vitestを順に実行します。結合テストはビルドしたLanguage Serverを起動し、LSPで通信します。

| コマンド | 用途 |
| --- | --- |
| `npm run b` | 既存のビルド成果物を削除してコンパイル |
| `npm run lint` | formeで書式・コードを検査 |
| `npm run fix` | formeの自動修正を適用 |
| `npm run format` | Biomeで整形 |
| `npm run format:check` | 書式を検査 |
| `npm run package` | VSIXを作成 |

依存関係は`package-lock.json`で固定します。依存関係を変更するときは`npm install`でlockfileも更新します。

## 実装構成

z-lsはVS Code拡張であり、サーバーの内部処理は外部向けのライブラリAPIではありません。

- [構文解析](server/src/zshParser/README.md)：字句解析、AST、原文の位置、探索・変換。
- [文書の付加情報](server/src/zshHydrator/README.md)：関数ドキュメント、制御コメント、ファイル単位の解析。
- [関数索引](server/src/refreshFunctions/README.md)：プロジェクトと開いている文書の管理、定義の索引。
- [診断](server/src/diagnostics/README.md)：シェルの名前解決、構文と引数の診断。
- [言語機能](server/src/connection/README.md)：補完、Hover、定義移動、署名、色分け。

プロセス・接続・タイマー等のI/Oは境界で扱います。解析は値を受け取り結果を返す関数で構成し、共有する解析結果は読み取り専用とします。索引や集約の構築に限って局所的な更新を行います。

### モジュール間の参照

`forme.json` の `modules.public` は、サーバー内で他のモジュールから呼び出せる処理をファイル単位で指定します。クラスの解析と編集支援では次の入口を使います。

- `findAll` と `mapAst` で構文木を探索・変換し、`literalWord` と `namedKey` で静的に読める引数を解釈します。
- `hydrateAst` で情報を付加した構文木から、`classesFromAst` で索引を構築し、`classInformationOf` と `classMethodAt` で宣言とメソッドの範囲を参照します。
- `analyzeCalls` で呼び出しを解決し、`sameClassFiles` で診断に使う宣言を再利用できるか判断します。
- サーバーは `zCompletion`、`zDefinition`、`validateTextDocument` を通して補完・定義移動・文書診断の要求に応答します。

## テスト

`server/test`は対象の実装に対応する位置に配置します。関数・条件・振る舞いをdescribeとtestで固定的に宣言し、入力の準備、対象の実行、結果の検証を区別します。

全Zshファイルの構文契約、LSPの応答、編集時の更新、未完成の構文や制限に達する入力も検証します。

## Language Serverの単体起動

VS Codeクライアントと同じオプションを利用します。

```sh
npm run b
node --no-allocation-site-pretenuring server/dist/server.js --stdio
```

# z.process

`z.install.mod process`で`process` modを導入します。

```zsh
z.process.list
z.process.list port=3000
z.process.list name=node
z.process.kill pid=12345
z.process.kill port=3000
z.process.kill name=node
```

`z.process.list`はPID・プロセス名・TCP待受ポートをタブ区切りで表示します。指定がなければ全件、`pid=`・`port=`・`name=`のいずれかを1つ指定すると絞り込みます。複数のポートはカンマ区切りとし、`-`はTCP待受が報告されなかったことを表します。取得できるのは現在のユーザーから見えるポートだけです。`REPLY`にはヘッダーを除いた行を返します。

名前は`ps -A -o comm=`と完全一致で照合し、OSの名前長制限も適用されます。ポートの一覧取得とポートによる絞り込みには`lsof`が必要です。ポート指定はTCP待受を対象とし、一覧には選択した各プロセスの報告された全待受ポートを表示します。

`z.process.kill`では対象の指定を1つだけ渡し、一致する全PIDへSIGTERMを送ります。成功は送信できたことを意味し、プロセスの終了を待たず直ちに戻ります。`REPLY`は送信に成功したPIDです。指定不正、該当なし、照会失敗、送信失敗では終了コード1を返します。

## プロセスの情報を取得する

`z.process.pid.list` は全PIDを配列で返します。`name=` と `port=` で絞り込めます。
以下の関数は `pid=` で対象を指定します。取得結果は `REPLY` に入ります。

```zsh
z.process.name pid=$$
z.process.command pid=$$
z.process.ppid pid=$$
z.process.pgid pid=$$
z.process.state pid=$$
z.process.started pid=$$
z.process.cpu.time pid=$$
z.process.memory.rss pid=$$
z.process.is.running pid=$$
```

CPU時間は累積マイクロ秒、常駐メモリはバイトです。開始時刻はLinuxでは起動後のtick数、macOSではpsのlstartです。commandはLinuxでは引数の配列、macOSでは表示用文字列です。is.runningは終了ステータスで生存を返します。

## scopeを分ける

`z.process.scope.create` は現在のプロセスを起点とするscopeを作成し、PIDを返します。子プロセスだけを分離する場合はサブシェルで呼び出します。

```zsh
(
  z.process.scope.create || exit 1
  z.process.scope.list pid=$REPLY
  print -l -- "${REPLY[@]}"
)
```

Linuxではsystemdのユーザーマネージャーとcgroup v2が必要です。既定の配置先は `app.slice` です。`z.process.scope.join pid=123` は起点が生存する既存のscopeへ参加します。macOSでは起点とその子孫を対象とし、joinは所属を確認します。

Linuxの起動処理では`z.process.scope.systemd.enter app.slice` で同じsliceの起点を引き継ぎます。未参加の場合は新しいscopeを作ります。
`z.process.scope.systemd.limit unit=example.slice cpu=2000000 memory=1073741824 create=true` は2 CPU相当、MemoryHighが1 GiBのsliceを作成します。既存のscopeやsliceを更新するときは `create=true` を省略します。
競合時の重みは `weight=200` のように指定します。CPUの時間上限と同時に反映できます。

プロセスツリーをまとめて観測する場合は、起点PIDと開始時刻の連想配列を `z.process.scope.sample roots=shells` に渡します。1回の `ps` から起点別にPID・累積CPU時間・RSS・開始時刻を返します。別の起点に属する子孫と `exclude=` で指定した部分木は重複して集計しません。

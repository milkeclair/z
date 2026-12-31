# z.daemon

`z.install.mod daemon` で導入します。最初の起動要求でユーザーごとの管理プロセスを起動します。

```zsh
z.daemon.start name=proxy scope=sample command=example.serve
z.daemon.status name=proxy scope=sample
z.daemon.pid name=proxy scope=sample
z.daemon.is.running name=proxy scope=sample
z.daemon.list
z.daemon.stop name=proxy scope=sample
```

`command` には、子のZshで `main.zsh` を読み込んだ後に呼べる関数を指定します。初期化が終了したら、その関数から `z.daemon.ready` を呼び出します。起動元の作業ディレクトリと環境変数を引き継ぎます。

同じ名前とscopeで再度起動すると、稼働中のPIDを返します。scopeの既定値は `default` です。管理プロセスが終了した場合は常駐ループで `z.daemon.maintain` を呼ぶか、次の起動・停止要求で復旧します。ログは `$Z_DAEMON_DIR`（既定 `${XDG_RUNTIME_DIR:-/tmp}/z-daemon-$EUID`）の `名前@scope.log` です。

実行ディレクトリを共有する処理では `z.daemon.prepare` で所有者と権限を確認した絶対パスを取得します。
`z.daemon.pid.list` は管理プロセスを含む稼働中のPIDを配列で返します。
`z.daemon.stop name=example on_stop=example.cleanup` は、停止済みの場合も実行ディレクトリを引数に後処理を呼びます。後処理の終了まで同じインスタンスの起動を待たせます。
起動ファイルでは `z.daemon.runtime name=example` が稼働中の実行ディレクトリを返します。

管理プロセスが起動要求を5秒間予約します。準備が済むと予約を解除し、以降はデーモン自身のロックで二重起動を防ぎます。起動元が消えた予約は期限後に再取得できます。
`z.daemon.status` は `starting`、`running`、`stopping`、`stopped`、`failed` を返します。停止要求を受けた時点で新しい利用を止めます。

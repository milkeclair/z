# z.socket

`z.install.mod socket` で導入します。待受・接続・受付で取得したFDは使用後に閉じます。

```zsh
z.socket.tcp.connect host=127.0.0.1 port=3000 || return 1
local fd=$REPLY
{
  z.socket.write fd=$fd content=$'GET / HTTP/1.0\r\n\r\n'
  z.socket.read fd=$fd timeout=2 && print -r -- "$REPLY"
} always {
  z.socket.close fd=$fd
}
```

TCPは `z.socket.tcp.listen port=3000`、Unixソケットは `z.socket.unix.listen path=/tmp/example.sock` で待ち受けます。Unixソケットの接続には `z.socket.unix.connect path=/tmp/example.sock` を使います。ソケットファイルは待受側で片付けます。

`z.socket.select timeout=100 11 12` は最大1秒待ち、読み取り可能なFDの配列を返します。待受FDには `z.socket.tcp.accept fd=11` または `z.socket.unix.accept fd=11` を使用します。readは1回分の受信データを返します。

`select` の `timeout=` はFDの前後いずれにも1回だけ指定できます。省略時は読み取り可能になるまで待機します。

`z.socket.tcp.peer fd=12` は接続相手のホストを `REPLY` に返します。

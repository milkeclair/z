# TCPポートで待ち受ける
#
# $port: 待受ポート
# REPLY: 取得したFD
# return: 0|1
#
# example:
#  z.socket.tcp.listen port=3000
#  # 成功時のREPLYの例: 12
z.socket.tcp.listen() {
  zmodload zsh/net/tcp || return 1
  z.arg.named port "$@" && local port=$REPLY
  z.int.is.between "$port" min=1 max=65535 signed=false || return 1
  ztcp -l "$port"
}

# TCPで接続する
#
# $host: 接続先
# $port: 接続先のポート
# REPLY: 取得したFD
# return: 0|1
#
# example:
#  z.socket.tcp.connect host=127.0.0.1 port=3000
#  # 成功時のREPLYの例: 12
z.socket.tcp.connect() {
  zmodload zsh/net/tcp || return 1
  z.arg.named port "$@" && local port=$REPLY
  z.int.is.between "$port" min=1 max=65535 signed=false || return 1
  z.arg.named host "$@" && local host=$REPLY
  z.is.not.null "$host" && ! z.str.start_with "$host" "-" || return 1
  ztcp "$host" "$port"
}

# 待機中の接続を1件受け付ける
#
# $fd: 待受FD
# REPLY: 取得したFD
# return: 0|1
#
# example:
#  z.socket.tcp.accept fd=11
#  # 成功時のREPLYの例: 12
z.socket.tcp.accept() {
  zmodload zsh/net/tcp || return 1
  z.arg.named fd "$@" && local fd=$REPLY
  z.socket.is._fd "$fd" || return 1
  ztcp -a -t "$fd"
}

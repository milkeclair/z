# Unixソケットで待ち受ける
#
# $path: ソケットの絶対パス
# REPLY: 取得したFD
# return: 0|1
#
# example:
#  z.socket.unix.listen path=/tmp/example.sock
#  # 成功時のREPLYの例: 12
z.socket.unix.listen() {
  zmodload zsh/net/socket || return 1
  z.arg.named path "$@" && local address=$REPLY
  z.str.start_with "$address" "/" || return 1
  zsocket -l "$address" || return 1
  z_socket_unix_fds[$REPLY]=1
}

# Unixソケットに接続する
#
# $path: ソケットの絶対パス
# REPLY: 取得したFD
# return: 0|1
#
# example:
#  z.socket.unix.connect path=/tmp/example.sock
#  # 成功時のREPLYの例: 12
z.socket.unix.connect() {
  zmodload zsh/net/socket || return 1
  z.arg.named path "$@" && local address=$REPLY
  z.str.start_with "$address" "/" || return 1
  zsocket "$address" || return 1
  z_socket_unix_fds[$REPLY]=1
}

# 待機中の接続を1件受け付ける
#
# $fd: 待受FD
# REPLY: 取得したFD
# return: 0|1
#
# example:
#  z.socket.unix.accept fd=11
#  # 成功時のREPLYの例: 12
z.socket.unix.accept() {
  zmodload zsh/net/socket || return 1
  z.arg.named fd "$@" && local fd=$REPLY
  z.socket.is._fd "$fd" || return 1
  zsocket -a -t "$fd" || return 1
  z_socket_unix_fds[$REPLY]=1
}

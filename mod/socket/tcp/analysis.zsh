# TCP接続の相手のホストを取得する
#
# $fd: 接続済みFD
# REPLY: 相手のホスト名またはアドレス
# return: 0|1
#
# example:
#  z.socket.tcp.peer fd=12
#  # 同じマシンから接続した場合のREPLYの例: 127.0.0.1
z.socket.tcp.peer() {
  z.arg.named fd "$@" && local target=$REPLY
  REPLY=""
  z.socket.is._fd "$target" || return 1
  zmodload zsh/net/tcp || return 1

  local listing fd type address port host remote_port
  listing=$(ztcp -L) || return 1
  while read -r fd type address port host remote_port; do
    z.is.eq "$fd" "$target" || continue
    REPLY=$host
    z.is.not.null "$host"
    return
  done <<< "$listing"
  return 1
}

# ソケットを閉じる
#
# $fd: 使用中のFD
# REPLY: null
# return: 0|1
#
# example:
#  z.socket.close fd=11
#  # FD11を閉じた場合のreturn: 0
z.socket.close() {
  z.arg.named fd "$@" && local fd=$REPLY
  z.socket.is._fd "$fd" || return 1
  if z.hash.has.key z_socket_unix_fds key="$fd"; then
    exec {fd}>&- || return 1
    unset "z_socket_unix_fds[$fd]"
  else
    zmodload zsh/net/tcp || return 1
    ztcp -c "$fd"
  fi
}

# ソケットから最大8192バイトを受け取る
#
# $fd: 入力FD
# $to?: 転送先FD
# $timeout?: 秒数
# REPLY: 受信データ。転送時は空
# return: 0（受信）、4（タイムアウト）、5（EOF）、その他はエラー
#
# example:
#  z.socket.read fd=11 timeout=1
#  # helloを受信した場合のREPLY: hello
z.socket.read() {
  z.arg.named fd "$@" && local fd=$REPLY
  z.socket.is._fd "$fd" || return 1
  zmodload zsh/system || return 1
  z.arg.named to "$@" && local out=$REPLY
  z.arg.named timeout "$@" && local timeout=$REPLY
  local -a args=(-i "$fd")
  if z.is.not.null "$timeout"; then
    z.str.is.match "$timeout" '^[0-9]+(\.[0-9]+)?$' || return 1
    args+=(-t "$timeout")
  fi
  REPLY=""
  if z.is.not.null "$out"; then
    z.socket.is._fd "$out" || return 1
    sysread "${args[@]}" -o "$out" -s 8192
  else
    sysread "${args[@]}" -s 8192 REPLY
  fi
}

# ソケットにデータを送信する
#
# $fd: 送信先FD
# $content: 送信データ
# REPLY: 送信バイト数
# return: 0|1
#
# example:
#  z.socket.write fd=11 content=hello
#  # 成功時のREPLY: 5
z.socket.write() {
  z.arg.named fd "$@" && local fd=$REPLY
  z.socket.is._fd "$fd" || return 1
  zmodload zsh/system || return 1
  z.arg.named content "$@" && local data=$REPLY
  local LC_ALL=C
  local written total=0
  while z.int.is.lt "$total" ${#data}; do
    syswrite -o "$fd" -c written -- "${data[total+1,-1]}" || return 1
    z.int.is.positive "$written" || return 1
    (( total += written ))
  done
  REPLY=$total
}

# 管理通信の1行を受信する
#
# $1: FD
# REPLY: 受信行
# return: 0|1
#
# example:
#  z.daemon.broker._read 12
#  # REPLYの例: status example@default
z.daemon.broker._read() {
  local line=""
  while z.int.is.lt ${#line} 1024; do
    z.socket.read fd=$1 timeout=1 || return 1
    line+=$REPLY
    if z.str.end_with "$line" $'\n'; then
      z.str.remove.suffix "$line" $'\n'
      return 0
    fi
  done
  return 1
}

# 管理ソケットへ問い合わせる
#
# $1: 実行ディレクトリ
# $2: 要求
# REPLY: 応答
# return: 0|1
#
# example:
#  z.daemon.broker._request /tmp/example "status proxy@default"
#  # 停止時のREPLY: stopped
z.daemon.broker._request() {
  # 起動確認と準備完了通知が重なった場合も、送信した要求は再実行しない。
  local client="" answer
  repeat 5; do
    if z.io.null z.socket.unix.connect path="$1/control.sock"; then
      client=$REPLY
      break
    fi
    sleep 0.05
  done
  z.is.not.null "$client" || return 1
  {
    z.socket.write fd=$client content="$2"$'\n' || return 1
    z.daemon.broker._read $client || return 1
    answer=$REPLY
  } always {
    z.socket.close fd=$client
  }
  REPLY=$answer
  z.is.not.eq "$answer" error
}

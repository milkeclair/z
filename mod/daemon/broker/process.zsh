# 管理要求を受け付ける
#
# $1: 実行ディレクトリ
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon.broker._serve /tmp/example
#  # 結果: control.sock で待受を開始する
z.daemon.broker._serve() {
  local dir=$1 listener client
  trap "" PIPE
  z.daemon._claim "$dir/broker" || return 1
  local lock=$REPLY
  rm -f -- "$dir/control.sock"
  z.socket.unix.listen path="$dir/control.sock" || return 1
  listener=$REPLY
  trap 'exit 0' INT TERM
  trap 'rm -f -- "$dir/control.sock" "$dir/broker.pid"' EXIT
  while true; do
    z.socket.select timeout=100 "$listener" || continue
    z.socket.unix.accept fd=$listener || continue
    client=$REPLY
    if z.daemon.broker._read $client; then
      local msg=$REPLY
      z.daemon.broker._dispatch "$dir" "$msg" || REPLY=error
      z.socket.write fd=$client content="$REPLY"$'\n' || :
    fi
    z.socket.close fd=$client
  done
}

# 登録・状態確認・停止要求を処理する
#
# $1: 実行ディレクトリ
# $2: 要求
# REPLY: 応答
# return: 0|1
#
# example:
#  z.daemon.broker._dispatch /tmp/example "status proxy@default"
#  # 停止時のREPLY: stopped
z.daemon.broker._dispatch() {
  local op=${2%% *} key=${2#* } pid
  REPLY=error
  [[ $key == ?*@?* && $key != *[^a-zA-Z0-9._@-]* ]] || return 1
  local file=$1/$key
  if ! z.daemon._identify "$file"; then
    REPLY=stopped
    return 0
  fi
  pid=$REPLY
  case $op in
    ready) print -r -- "$pid" >| "$file.ready" || { REPLY=error; return 1; } ;;
    stop) kill -TERM -- "$pid" || { REPLY=error; return 1; } ;;
    status|reserve) ;;
    *) REPLY=error; return 1 ;;
  esac
  REPLY=starting
  if [[ -f $file.ready && $(<"$file.ready") == $pid ]]; then
    REPLY=$pid
  fi
}

# 停止中の管理プロセスを起動して再接続する
#
# $1: 実行ディレクトリ
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon.broker._ensure /tmp/example
#  # 待受開始後のreturn: 0
z.daemon.broker._ensure() {
  if [[ -S $1/control.sock ]] && z.daemon._identify "$1/broker"; then
    return 0
  fi
  z.daemon._spawn "$1" broker z.daemon.broker._serve
  local delay
  for delay in 0.1 0.5 1 2 5; do
    sleep $delay
    if [[ -S $1/control.sock ]] && z.daemon._identify "$1/broker"; then
      return 0
    fi
  done
  return 1
}

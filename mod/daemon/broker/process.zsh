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
    if [[ ! -S $dir/control.sock ]]; then
      z.socket.close fd="$listener" || return 1
      z.socket.unix.listen path="$dir/control.sock" || return 1
      listener=$REPLY
    fi
    z.daemon.broker._recover "$dir"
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
  z.str.partition "$2" " " literal=true
  local op=$REPLY[1] key=$REPLY[2] pid
  REPLY=error
  z.daemon.is._key "$key" || return 1
  local file=$1/$key
  case $op in
    status) z.daemon._state "$file" ;;
    reserve)
      z.daemon._state "$file"
      case $REPLY in
        stopped|failed)
          zmodload zsh/datetime || return 1
          z.file.write path="$file.reserve" content=$(( EPOCHSECONDS + 5 )) || return 1
          rm -f -- "$file.failed" "$file.stopping"
          REPLY=reserved
          ;;
      esac
      ;;
    ready|stop)
      z.daemon._identify "$file" || return 1
      pid=$REPLY
      if z.file.exists "$file.stopping"; then
        REPLY=stopping
      elif z.is.eq "$op" ready; then
        z.file.write path="$file.ready" content="$pid" || return 1
        rm -f -- "$file.reserve"
        REPLY=$pid
      else
        z.file.write path="$file.stopping" content="$pid" || return 1
        if ! kill -TERM -- "$pid"; then
          rm -f -- "$file.stopping"
          return 1
        fi
        REPLY=stopping
      fi
      ;;
    *) return 1 ;;
  esac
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
  local delay
  for delay in 0.1 0.5 1 2 5; do
    if ! z.daemon._identify "$1/broker"; then
      z.daemon._spawn "$1" broker z.daemon.broker._serve
    fi
    sleep $delay
    if [[ -S $1/control.sock ]] && z.daemon._identify "$1/broker"; then
      return 0
    fi
  done
  return 1
}

# 終了通知を残せなかったインスタンスの後処理を行う
#
# $1: 実行ディレクトリ
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon.broker._recover /tmp/example
#  # 結果: 終了したインスタンスの登録を解除する
z.daemon.broker._recover() {
  local dir=$1 file key lock handler
  for file in "$dir"/*@*.reserve(N); do
    if z.file.exists "$file:r.failed"; then
      rm -f -- "$file"
      continue
    fi
    z.daemon.is._reserved "$file:r" && continue
    z.daemon._identify "$file:r" && continue
    z.file.write path="$file:r.failed" content=expired || continue
    rm -f -- "$file"
  done
  for file in "$dir"/*@*.ready(N); do
    z.path.stem "$file" && key=$REPLY
    z.daemon.is._key "$key" || continue
    z.daemon._identify "$dir/$key" && continue
    # 再任命との競合を防ぐため、予約と同じロックの下で再確認する。
    zsystem flock -t 0 -f lock "$dir/$key.start" 2>/dev/null || continue
    {
      z.file.exists "$file" || continue
      z.daemon._identify "$dir/$key" && continue
      handler="z.${key%@*}.daemon._recover"
      if z.hash.has.key functions key="$handler"; then
        "$handler" "$dir" "${key#*@}" || continue
      fi
      if z.file.not.exists "$dir/$key.stopping"; then
        z.file.write path="$dir/$key.failed" content=exited || continue
      fi
      rm -f -- "$dir/$key.ready" "$dir/$key.pid" "$dir/$key.stopping"
    } always {
      zsystem flock -u "$lock"
    }
  done
}

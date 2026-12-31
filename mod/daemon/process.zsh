# 所有者専用の実行ディレクトリを準備する
#
# REPLY: ディレクトリの絶対パス
# return: 0|1
#
# example:
#  z.daemon.prepare
#  # REPLYの例: /run/user/1000/z-daemon-1000
z.daemon.prepare() {
  zmodload zsh/stat || return 1
  local dir=${Z_DAEMON_DIR:-${XDG_RUNTIME_DIR:-/tmp}/z-daemon-$EUID}
  [[ $dir == /* && ! -L $dir ]] || return 1
  [[ -d $dir ]] || (umask 077; mkdir -- "$dir") 2>/dev/null
  local -A info
  [[ -d $dir && -O $dir && ! -L $dir ]] && zstat -H info -- "$dir" || return 1
  (( (info[mode] & 8#77) == 0 )) || return 1
  REPLY=$dir
}

# 常駐するプロセスがインスタンスを占有する
#
# $1: 状態ファイルの接頭辞
# REPLY: ロックFD
# return: 0|1
#
# example:
#  z.daemon._claim /tmp/example/worker
#  # 成功時のREPLYの例: 12
z.daemon._claim() {
  zmodload zsh/system || return 1
  local file=$1 lock
  : >> "$file.lock" || return 1
  zsystem flock -t 0 -f lock "$file.lock" 2>/dev/null || return 1
  z.process.started pid=$$ || return 1
  rm -f -- "$file.ready"
  print -r -- "$$ $REPLY" >| "$file.pid" || return 1
  REPLY=$lock
}

# 起動元の環境を引き継いで常駐用シェルを起動する
#
# $1: 実行ディレクトリ
# $2: 識別子
# $3: 常駐関数
# REPLY: 子のPID
# return: 0|1
#
# example:
#  z.daemon._spawn /tmp/example broker z.daemon.broker._serve
#  # REPLYの例: 123
z.daemon._spawn() {
  local dir=$1 key=$2 fn=$3
  Z_ROOT=$z_root command zsh -fc '
    umask 077
    unset z_mode
    source "$Z_ROOT/main.zsh" || exit 1
    if [[ -n $Z_PROCESS_SCOPE_PID ]]; then
      z.process.scope.create || exit 1
    fi
    if [[ $2 == broker ]]; then
      z.daemon.broker._serve "$1"
    else
      z.daemon._worker "$1" "$2" "$3"
    fi
  ' z_daemon "$dir" "$key" "$fn" </dev/null >>"$dir/$key.log" 2>&1 &!
  REPLY=$!
}

# 排他ロックを保持して常駐関数を実行する
#
# $1: 実行ディレクトリ
# $2: 識別子
# $3: 関数名
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon._worker /tmp/example proxy@default example.serve
#  # 結果: example.serveを実行する
z.daemon._worker() {
  typeset -g z_daemon_dir=$1 z_daemon_key=$2
  z.daemon._claim "$1/$2" || return 1
  local instance_lock=$REPLY
  trap 'exit 0' TERM INT
  trap 'rm -f -- "$z_daemon_dir/$z_daemon_key.pid" "$z_daemon_dir/$z_daemon_key.ready"' EXIT
  "$3"
}

# 常駐関数から準備完了を通知する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon.ready
#  # 登録済みデーモンでのreturn: 0
z.daemon.ready() {
  [[ -n $z_daemon_key && -n $z_daemon_dir ]] || return 1
  z.daemon.broker._request "$z_daemon_dir" "ready $z_daemon_key" || return 1
  [[ $REPLY == $$ ]]
}

# デーモンの準備完了を待つ。起動済みなら既存のPIDを返す
#
# $name: デーモン名
# $scope?: インスタンス名（既定 default）
# $command: main.zshの読み込み後に使える常駐関数
# REPLY: PID
# return: 0|1
#
# example:
#  z.daemon.start name=example command=example.serve
#  # 関数がreadyを通知した場合のREPLYの例: 123
z.daemon.start() {
  z.arg.named command "$@" && local fn=$REPLY
  [[ -n $fn && $fn != -* && -n ${functions[$fn]} ]] || return 1
  z.daemon._key "$@" || return 1
  local key=$REPLY
  z.daemon.prepare || return 1
  local dir=$REPLY lock
  zmodload zsh/system || return 1
  : >> "$dir/$key.start" || return 1
  zsystem flock -t 10 -f lock "$dir/$key.start" || return 1
  {
    z.daemon.broker._ensure "$dir" || return 1
    z.daemon.broker._request "$dir" "reserve $key" || return 1
    local child=""
    if [[ $REPLY == stopped ]]; then
      z.daemon._spawn "$dir" "$key" "$fn"
      child=$REPLY
      REPLY=starting
    fi
    repeat 100; do
      if [[ $REPLY == <1-> ]]; then
        return 0
      fi
      if [[ -n $child ]] && ! kill -0 "$child" 2>/dev/null; then
        return 1
      fi
      sleep 0.05
      z.daemon.broker._request "$dir" "status $key" || return 1
    done
    if [[ -n $child ]] && z.daemon.identify "$dir/$key" && [[ $REPLY == $child ]]; then
      kill -TERM -- "$child"
    fi
    return 1
  } always {
    zsystem flock -u $lock
  }
}

# 終了を要求しロックの解放を待つ
#
# $name: デーモン名
# $scope?: インスタンス名（既定 default）
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon.stop name=example
#  # 停止時のreturn: 0
z.daemon.stop() {
  z.daemon._key "$@" || return 1
  local key=$REPLY
  z.daemon.prepare || return 1
  local dir=$REPLY
  z.daemon.identify "$dir/$key" || return 1
  z.daemon.broker._ensure "$dir" || return 1
  z.daemon.broker._request "$dir" "stop $key" || return 1
  repeat 100; do
    z.daemon.identify "$dir/$key" || return 0
    sleep 0.05
  done
  return 1
}

# 常駐処理から管理プロセスの消失を確認し、停止時は登録を復元する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon.maintain
#  # 管理ソケットが有効なら return: 0
z.daemon.maintain() {
  [[ -n $z_daemon_dir && -n $z_daemon_key ]] || return 1
  if [[ -S $z_daemon_dir/control.sock && -n $z_daemon_broker_pid ]] && kill -0 "$z_daemon_broker_pid" 2>/dev/null; then
    return 0
  fi
  z.daemon.broker._ensure "$z_daemon_dir" || return 1
  z.daemon.identify "$z_daemon_dir/broker" || return 1
  typeset -g z_daemon_broker_pid=$REPLY
  z.daemon.ready
}

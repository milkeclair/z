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
  z.daemon._directory || return 1
  local dir=$REPLY
  z.dir.exists "$dir" || (umask 077; z.dir.make path="$dir") 2>/dev/null
  local -A info
  z.dir.exists "$dir" && [[ -O $dir && ! -L $dir ]] && zstat -H info -- "$dir" || return 1
  z.int.is.zero $(( info[mode] & 8#77 )) || return 1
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
  z.file.write path="$file.pid" content="$$ $REPLY"$'\n' || return 1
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
    # systemdのない環境でも、管理外のシェルからは単独で起動できる。
    if z.is.not.null "$Z_PROCESS_SCOPE_PID" || z.str.start_with "$OSTYPE" darwin ||
       [[ -S ${XDG_RUNTIME_DIR:-/run/user/$EUID}/bus ]]; then
      z.process.scope.create || exit 1
    fi
    if z.is.eq "$2" broker; then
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
  z.daemon.is._reserved "$1/$2" || return 1
  z.daemon._claim "$1/$2" || return 1
  local instance_lock=$REPLY
  trap 'exit 143' TERM INT
  trap 'z.daemon._finish "$z_daemon_dir/$z_daemon_key" "$?"' EXIT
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
  z.is.not.null "$z_daemon_key" && z.is.not.null "$z_daemon_dir" || return 1
  z.daemon.broker._request "$z_daemon_dir" "ready $z_daemon_key" || return 1
  z.is.eq "$REPLY" "$$"
}

# デーモンの準備完了を待つ。起動済みなら既存のPIDを返す
#
# $name: デーモン名
# $scope?: インスタンス名（既定 default）
# $command: main.zshの読み込み後に使える常駐関数
# $on_stop?: 実行ディレクトリとscopeを受け取る後処理関数
# REPLY: PID
# return: 0|1
#
# example:
#  z.daemon.start name=example command=example.serve
#  # 関数がreadyを通知した場合のREPLYの例: 123
z.daemon.start() {
  z.arg.named command "$@" && local fn=$REPLY
  z.is.not.null "$fn" && z.hash.has.key functions "key=$fn" || return 1
  z.arg.named on_stop "$@" && local callback=$REPLY
  if z.is.not.null "$callback"; then
    z.hash.has.key functions "key=$callback" || return 1
  fi
  z.daemon._key "$@" || return 1
  z.daemon._with_lock "$REPLY" z.daemon.start._locked "$fn" "$callback"
}

# 起動と停止が同じインスタンスを同時に操作しないようにする
#
# $1: インスタンスの識別子
# $2: ロック中に呼ぶ関数
# $@?: 関数へ渡す追加の引数
# REPLY: 関数の戻り値
# return: 呼び出した関数の終了コード、準備失敗時は1
#
# example:
#  z.daemon._with_lock example@default z.daemon.start._locked example.serve
#  # 起動時のREPLYの例: 123
z.daemon._with_lock() {
  local key=$1 fn=$2
  shift 2
  z.daemon.prepare || return 1
  local dir=$REPLY lock
  zmodload zsh/system || return 1
  : >> "$dir/$key.start" || return 1
  zsystem flock -t 10 -f lock "$dir/$key.start" || return 1
  {
    "$fn" "$dir" "$key" "$@"
  } always {
    zsystem flock -u $lock
  }
}

# 終了を待ち、次回起動を許可する前に後処理を実行する
#
# $name: デーモン名
# $on_stop?: 停止済みの場合も実行する後処理関数
# $scope?: インスタンス名（既定 default）
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon.stop name=example
#  # 停止時のreturn: 0
z.daemon.stop() {
  z.arg.named on_stop "$@" && local callback=$REPLY
  if z.is.not.null "$callback"; then
    z.hash.has.key functions "key=$callback" || return 1
  fi
  z.daemon._key "$@" || return 1
  z.daemon._with_lock "$REPLY" z.daemon.stop._locked "$callback"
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
  z.is.not.null "$z_daemon_dir" && z.is.not.null "$z_daemon_key" || return 1
  if [[ -S $z_daemon_dir/control.sock ]] && z.is.not.null "$z_daemon_broker_pid" && kill -0 "$z_daemon_broker_pid" 2>/dev/null; then
    return 0
  fi
  z.daemon.broker._ensure "$z_daemon_dir" || return 1
  z.daemon._identify "$z_daemon_dir/broker" || return 1
  local broker=$REPLY
  z.daemon.ready || return 1
  typeset -g z_daemon_broker_pid=$broker
}

# 稼働中に登録した後処理を通常終了時と異常終了後の復旧で共有する
#
# $1: 状態ファイルの接頭辞
# $2: 終了コード。強制終了を検出した場合は1
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon._finish /tmp/run/example@default 1
#  # 結果: 後処理を終えて失敗を記録し、PIDの登録を解除する
z.daemon._finish() {
  local file=$1 result=$2
  if z.file.not.exists "$file.stopping"; then
    if z.file.not.exists "$file.ready"; then
      z.file.write path="$file.failed" content=initialization || return 1
    elif z.int.is.not.zero "$result"; then
      z.file.write path="$file.failed" content=exited || return 1
    fi
  fi
  if z.file.exists "$file.on_stop"; then
    z.file.read path="$file.on_stop" || return 1
    local callback=$REPLY
    z.hash.has.key functions "key=$callback" || return 1
    z.path.dir "$file" && local dir=$REPLY
    "$callback" "$dir" "${file##*@}" || return 1
  fi
  rm -f -- "$file.on_stop" "$file.pid" "$file.ready" "$file.stopping"
}

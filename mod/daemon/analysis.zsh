# ファイル名に使える識別子を作る
#
# $name: デーモン名
# $scope?: インスタンス名（既定 default）
# REPLY: 名前とscopeを連結した識別子
# return: 0|1
#
# example:
#  z.daemon._key name=example
#  # REPLY: example@default
z.daemon._key() {
  z.arg.named name "$@" && local name=$REPLY
  z.arg.named scope "$@" default=default && local scope=$REPLY
  local key="$name@$scope"
  z.daemon.is._key "$key" || return 1
  REPLY=$key
}

# 起動時刻とインスタンスロックを照合する
#
# $1: 状態ファイルの接頭辞
# REPLY: PID
# return: 0|1
#
# example:
#  z.daemon._identify /tmp/example/worker
#  # 稼働中のREPLYの例: 123
z.daemon._identify() {
  z.int.is.eq $# 1 && z.str.start_with "$1" / || return 1
  local file=$1 pid started lock
  z.file.exists "$file.pid" && z.file.exists "$file.lock" || return 1
  IFS=' ' read -r pid started < "$file.pid" || return 1
  z.int.is.positive "$pid" && z.is.not.null "$started" || return 1
  zmodload zsh/system || return 1
  # 自分のロックを取り直して解放すると常駐中の排他も失われる。
  if z.is.eq "$pid" "$sysparams[pid]" && z.is.eq "$file" "$z_daemon_dir/$z_daemon_key"; then
    REPLY=$pid
    return 0
  fi
  if zsystem flock -t 0 -f lock "$file.lock" 2>/dev/null; then
    zsystem flock -u $lock
    return 1
  fi
  z.process.started pid=$pid 2>/dev/null && z.is.eq "$REPLY" "$started" || return 1
  REPLY=$pid
}

# 準備完了したデーモンのPIDを返す
#
# $name: デーモン名
# $scope?: インスタンス名（既定 default）
# REPLY: PID
# return: 0|1
#
# example:
#  z.daemon.pid name=example
#  # 稼働時のREPLYの例: 123
z.daemon.pid() {
  z.daemon._key "$@" || return 1
  local key=$REPLY
  z.daemon.prepare || return 1
  local dir=$REPLY
  z.daemon._state "$dir/$key"
  z.int.is.positive "$REPLY"
}

# デーモンの状態を表示する
#
# $name: デーモン名
# $scope?: インスタンス名（既定 default）
# REPLY: 状態
# return: 0|1
#
# example:
#  z.daemon.status name=example
#  # 出力例: running
z.daemon.status() {
  z.daemon._key "$@" || return 1
  local key=$REPLY
  z.daemon.prepare || return 1
  local dir=$REPLY
  z.daemon._state "$dir/$key"
  z.int.is.positive "$REPLY" && REPLY=running
  local state=$REPLY
  z.io message="$state"
  REPLY=$state
}

# 稼働中のデーモンを表示する
#
# REPLY: タブ区切りの行
# return: 0|1
#
# example:
#  z.daemon.list
#  # 出力例: example<TAB>default<TAB>123
z.daemon.list() {
  z.daemon.prepare || return 1
  local dir=$REPLY file key
  local -a rows=()
  for file in "$dir"/*@*.pid(N); do
    z.path.stem "$file" && key=$REPLY
    z.daemon._identify "$dir/$key" || continue
    rows+=("${key%@*}"$'\t'"${key#*@}"$'\t'"$REPLY")
  done
  z.arr.join.line "${rows[@]}"
  local result=$REPLY
  z.is.not.null "$result" && z.io message="$result"
  REPLY=$result
}

# 実行ディレクトリのパスを解決する
#
# REPLY: ディレクトリの絶対パス
# return: 0|1
#
# example:
#  z.daemon._directory
#  # REPLYの例: /tmp/z-daemon-501
z.daemon._directory() {
  REPLY=${Z_DAEMON_DIR:-${XDG_RUNTIME_DIR:-/tmp}/z-daemon-$EUID}
  z.str.start_with "$REPLY" / && [[ ! -L $REPLY ]]
}

# 稼働中のデーモンの実行ディレクトリを返す
#
# $name: デーモン名
# $scope?: インスタンス名（既定 default）
# REPLY: 実行ディレクトリ
# return: 0|1
#
# example:
#  z.daemon.runtime name=governor
#  # 稼働時のREPLYの例: /tmp/z-daemon-501
z.daemon.runtime() {
  z.daemon._directory && z.dir.exists "$REPLY" || return 1
  z.daemon.is.running "$@" || return 1
  z.daemon._directory
}

# 起動待ちのクライアントと状態表示に同じ判定結果を返す
#
# $1: 状態ファイルの接頭辞
# REPLY: 準備完了時のPID、またはstarting、stopping、stopped、failed
# return: 0
#
# example:
#  z.daemon._state /tmp/run/example@default
#  # 起動待ちのREPLY: starting
z.daemon._state() {
  local file=$1
  if z.daemon._identify "$file"; then
    local pid=$REPLY
    if z.file.exists "$file.stopping"; then
      REPLY=stopping
    elif z.daemon.is._ready "$file" "$pid"; then
      REPLY=$pid
    else
      REPLY=starting
    fi
  elif z.file.exists "$file.failed"; then
    REPLY=failed
  elif z.daemon.is._reserved "$file"; then
    REPLY=starting
  elif z.file.exists "$file.reserve"; then
    REPLY=failed
  else
    REPLY=stopped
  fi
}

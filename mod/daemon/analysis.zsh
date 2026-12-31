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
  z.daemon._instance "$name" "$scope"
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
  [[ $# == 1 && $1 == /* ]] || return 1
  local file=$1 pid started lock
  [[ -f $file.pid && -f $file.lock ]] || return 1
  IFS=' ' read -r pid started < "$file.pid" || return 1
  [[ $pid == <1-> && -n $started ]] || return 1
  zmodload zsh/system || return 1
  # 自分のロックを取り直して解放すると常駐中の排他も失われる。
  if [[ $pid == $sysparams[pid] && $file == "$z_daemon_dir/$z_daemon_key" ]]; then
    REPLY=$pid
    return 0
  fi
  if zsystem flock -t 0 -f lock "$file.lock" 2>/dev/null; then
    zsystem flock -u $lock
    return 1
  fi
  z.process.started pid=$pid 2>/dev/null && [[ $REPLY == "$started" ]] || return 1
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
  [[ -f "$dir/$key.ready" ]] || return 1
  z.daemon._identify "$dir/$key" || return 1
  [[ $(<"$dir/$key.ready") == $REPLY ]]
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
  if z.daemon._identify "$dir/$key"; then
    if [[ -f $dir/$key.ready && $(<"$dir/$key.ready") == $REPLY ]]; then
      REPLY=running
    else
      REPLY=starting
    fi
  else
    REPLY=stopped
  fi
  print -r -- "$REPLY"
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
    key=${file:t:r}
    z.daemon._identify "$dir/$key" || continue
    rows+=("${key%@*}"$'\t'"${key#*@}"$'\t'"$REPLY")
  done
  REPLY=${(F)rows}
  [[ -z $REPLY ]] || print -r -- "$REPLY"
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
  [[ $REPLY == /* && ! -L $REPLY ]]
}

# 起動ファイルから使えるよう、z本体を読み込まずに稼働中の実行ディレクトリを取得する
#
# $1: デーモン名
# $2?: インスタンス名（既定 default）
# REPLY: 実行ディレクトリ
# return: 0|1
#
# example:
#  z.daemon.runtime governor
#  # 稼働時のREPLYの例: /tmp/z-daemon-501
z.daemon.runtime() {
  local name=$1 scope=${2:-default}
  z.daemon._instance "$name" "$scope" || return 1
  local key=$REPLY
  z.daemon._directory || return 1
  local dir=$REPLY pid lock
  local file="$dir/$key"
  [[ -O $dir && -f $file.ready && -f $file.lock ]] || return 1
  IFS= read -r pid < "$file.ready" || return 1
  [[ $pid == <1-> ]] && kill -0 "$pid" 2>/dev/null || return 1
  zmodload zsh/system || return 1
  if zsystem flock -t 0 -f lock "$file.lock" 2>/dev/null; then
    zsystem flock -u "$lock"
    return 1
  fi
  REPLY=$dir
}

# インスタンス名を検証し、ファイル名に使える識別子を返す
#
# $1: デーモン名
# $2: インスタンス名
# REPLY: 識別子
# return: 0|1
#
# example:
#  z.daemon._instance example default
#  # REPLY: example@default
z.daemon._instance() {
  local name=$1 scope=$2
  [[ $name == [a-zA-Z0-9]* && $scope == [a-zA-Z0-9]* && $name$scope != *[^a-zA-Z0-9_.-]* ]] || return 1
  REPLY="$name@$scope"
}

# 所有者専用の実行ディレクトリを準備する
#
# REPLY: ディレクトリの絶対パス
# return: 0|1
#
# example:
#  z.daemon._dir
#  # REPLYの例: /run/user/1000/z-daemon-1000
z.daemon._dir() {
  zmodload zsh/stat || return 1
  local dir=${Z_DAEMON_DIR:-${XDG_RUNTIME_DIR:-/tmp}/z-daemon-$EUID}
  [[ $dir == /* && ! -L $dir ]] || return 1
  [[ -d $dir ]] || (umask 077; mkdir -- "$dir") 2>/dev/null
  local -A info
  [[ -d $dir && -O $dir && ! -L $dir ]] && zstat -H info -- "$dir" || return 1
  (( (info[mode] & 8#77) == 0 )) || return 1
  REPLY=$dir
}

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
  [[ $name == [a-zA-Z0-9]* && $scope == [a-zA-Z0-9]* && $name$scope != *[^a-zA-Z0-9._-]* ]] || return 1
  REPLY="$name@$scope"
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
  local file=$1 pid started lock
  [[ -f $file.pid && -f $file.lock ]] || return 1
  IFS=' ' read -r pid started < "$file.pid" || return 1
  [[ $pid == <1-> && -n $started ]] || return 1
  zmodload zsh/system || return 1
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
  z.daemon._dir || return 1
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
  z.daemon._dir || return 1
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
  z.daemon._dir || return 1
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

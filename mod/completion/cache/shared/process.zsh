# 検証済みの結果を一時ファイル経由で公開する
#
# $dir: キャッシュディレクトリ（ロック取得済み）
# $key: キャッシュキー
# $result: 結果ファイル
# return: 0|1
#
# example:
#  z.completion.cache.shared._publish dir=/tmp/z/cache key=key result=/tmp/z/job/result
#  # 変更後: キャッシュディレクトリにresultとmanifestが存在する
z.completion.cache.shared._publish() {
  z.arg.named dir "$@" && local dir=$REPLY
  z.arg.named key "$@" && local key=$REPLY
  z.arg.named result "$@" && local result=$REPLY
  local temp
  temp=$(command mktemp -d "$dir/.build.XXXXXXXX") || return 1

  {
    command cp -- "$result" "$temp/result" || return 1
    z.completion.cache.shared._digest "$temp/result" || return 1
    local digest=$REPLY
    z.file.write path="$temp/manifest" content="$key $digest" || return 1
    command mv -f -- "$temp/result" "$dir/result" || return 1
    command mv -f -- "$temp/manifest" "$dir/manifest"
  } always {
    z.dir.remove path="$temp"
  }
}

# 同一のソースから生成した補完キャッシュをシェル間で再利用する
#
# $result: ジョブの結果ファイル
# return: 0|1
#
# example:
#  z.completion.cache.shared._result result=/tmp/z/job/result
#  # return: 0
#  # 変更後: resultへsource可能な補完キャッシュが保存される
z.completion.cache.shared._result() {
  z.arg.named result "$@" && local result=$REPLY
  z.is.null "$result" && return 1

  if ! z.completion.cache.shared._prepare; then
    z.completion.cache.build._result result="$result"
    return $?
  fi

  local dir=$REPLY
  if ! z.completion.cache.shared._lock "$dir/lock"; then
    z.completion.cache.build._result result="$result"
    return $?
  fi
  local lock_fd=$REPLY

  {
    z.completion.cache.shared._locked_result dir="$dir" result="$result"
  } always {
    zsystem flock -u "$lock_fd"
  }
}

# 所有者専用の共有キャッシュディレクトリを準備する
#
# REPLY: キャッシュディレクトリ
# return: 0|1
#
# example:
#  # SHA-256とflockを利用でき、キャッシュ先が自身の所有の場合
#  z.completion.cache.shared._prepare
#  # REPLYの例: ~/.cache/z/completion/<SHA-256>
z.completion.cache.shared._prepare() {
  zmodload zsh/stat || return 1
  zmodload zsh/system || return 1
  zsystem supports flock || return 1

  z.completion.cache.shared._directory || return 1
  local dir=$REPLY
  z.path.dir "$dir" && local base=$REPLY

  # z.dir.makeは既存ディレクトリでは失敗を返すため、存在確認と分ける。
  if z.dir.not.exists "$base"; then
    (umask 077; z.dir.make path="$base")
  fi
  z.completion.cache.shared.is._private_dir "$base" || return 1
  if z.dir.not.exists "$dir"; then
    (umask 077; z.dir.make path="$dir")
  fi
  z.completion.cache.shared.is._private_dir "$dir" || return 1

  REPLY=$dir
}

# ロックファイルを検証し、排他ロックを取得する
#
# $1: ロックファイルのパス
# REPLY: ロックのファイルディスクリプタ
# return: 0|1
#
# example:
#  # 所有者専用ディレクトリ内のロックファイルの場合
#  z.completion.cache.shared._lock /tmp/z-cache/lock
#  # REPLYの例: 11
z.completion.cache.shared._lock() {
  local lock=$1
  z.guard; {
    [[ -L "$lock" ]] && return 1
    if [[ -e "$lock" ]]; then
      z.completion.cache.shared.is._owned_file "$lock" || return 1
    fi
  }
  if z.file.not.exists "$lock"; then
    (umask 077; z.file.make path="$lock")
  fi
  z.completion.cache.shared.is._owned_file "$lock" || return 1

  local lock_fd
  zsystem flock -f lock_fd "$lock" || return 1
  REPLY=$lock_fd
}

# ロック取得済みのキャッシュを再利用するか、構築する
#
# $dir: キャッシュディレクトリ
# $result: ジョブの結果ファイル
# return: 0|1
#
# example:
#  # ロックを保持していて、キャッシュを生成できる場合
#  z.completion.cache.shared._locked_result dir=/tmp/z-cache result=/tmp/z-job/result
#  # return: 0
z.completion.cache.shared._locked_result() {
  z.arg.named dir "$@" && local dir=$REPLY
  z.arg.named result "$@" && local result=$REPLY

  if ! z.completion.cache.shared._key; then
    z.completion.cache.build._result result="$result"
    return $?
  fi
  local key=$REPLY

  if z.completion.cache.shared.is._hit dir="$dir" key="$key"; then
    command cp -- "$dir/result" "$result"
    return $?
  fi

  z.completion.cache.build._result result="$result" || return 1
  # 構築中にソースが更新された結果を共有しない。
  if z.completion.cache.shared._key && z.is.eq "$REPLY" "$key"; then
    z.completion.cache.shared._publish dir="$dir" key="$key" result="$result" || true
  fi
  return 0
}

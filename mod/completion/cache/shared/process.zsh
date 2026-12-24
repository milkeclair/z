# 検証済みの結果を一時ファイル経由で公開する
#
# $1: キャッシュディレクトリ（ロック取得済み）
# $2: キャッシュキー
# $3: 結果ファイル
# return: 0|1
#
# example:
#  z.completion.cache.shared._publish /tmp/z/cache key /tmp/z/job/result
#  # 変更後: キャッシュディレクトリにresultとmanifestが存在する
z.completion.cache.shared._publish() {
  local dir=$1 key=$2 result=$3
  local temp
  temp=$(command mktemp -d "$dir/.build.XXXXXXXX") || return 1

  {
    command cp -- "$result" "$temp/result" || return 1
    z.completion.cache.shared._digest "$temp/result" || return 1
    local digest=$REPLY
    print -r -- "$key $digest" > "$temp/manifest" || return 1
    command mv -f -- "$temp/result" "$dir/result" || return 1
    command mv -f -- "$temp/manifest" "$dir/manifest"
  } always {
    command rm -rf -- "$temp"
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

  if ! z.completion.cache.shared._directory; then
    z.completion.cache.build._result result="$result"
    return $?
  fi

  local dir=$REPLY
  local lock="$dir/lock"
  local lockfd
  if [[ -L "$lock" || ( -e "$lock" && ( ! -f "$lock" || ! -O "$lock" ) ) ]] ||
     ! (umask 077; : >> "$lock") ||
     ! zsystem flock -f lockfd "$lock"; then
    z.completion.cache.build._result result="$result"
    return $?
  fi

  {
    if ! z.completion.cache.shared._key; then
      z.completion.cache.build._result result="$result"
      return $?
    fi
    local key=$REPLY

    if z.completion.cache.shared.is._hit "$dir" "$key"; then
      command cp -- "$dir/result" "$result"
      return $?
    fi

    z.completion.cache.build._result result="$result" || return 1
    # 構築中にソースが更新された結果を共有しない。
    if z.completion.cache.shared._key && [[ "$REPLY" == "$key" ]]; then
      z.completion.cache.shared._publish "$dir" "$key" "$result" || true
    fi
    return 0
  } always {
    zsystem flock -u "$lockfd"
  }
}

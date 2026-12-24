# ディレクトリが所有者専用であるか確認する
#
# $1: ディレクトリのパス
# return: 0|1
#
# example:
#  # /tmp/z-cacheが自身の所有、モード700で実ディレクトリの場合
#  z.completion.cache.shared.is._private_dir /tmp/z-cache
#  # return: 0
z.completion.cache.shared.is._private_dir() {
  local dir=$1
  z.dir.exists "$dir" && [[ -O "$dir" && ! -L "$dir" ]] || return 1

  local -A info
  zstat -H info -- "$dir" || return 1
  z.int.is.zero $((info[mode] & 8#77))
}

# ファイルが自身の所有する実ファイルであるか確認する
#
# $1: ファイルのパス
# return: 0|1
#
# example:
#  # /tmp/z-cache/resultが自身の所有する通常ファイルの場合
#  z.completion.cache.shared.is._owned_file /tmp/z-cache/result
#  # return: 0
z.completion.cache.shared.is._owned_file() {
  z.file.exists "$1" && [[ -O "$1" && ! -L "$1" ]]
}

# キャッシュが現在のキーと内容ハッシュに一致するか確認する
#
# $dir: キャッシュディレクトリ
# $key: キャッシュキー
# return: 0|1
#
# example:
#  # 保存済みのキーとファイルのSHA-256が一致する場合
#  z.completion.cache.shared.is._hit dir=/tmp/z/cache key=key
#  # return: 0
z.completion.cache.shared.is._hit() {
  z.arg.named dir "$@" && local dir=$REPLY
  z.arg.named key "$@" && local key=$REPLY
  local file
  for file in "$dir/result" "$dir/manifest"; do
    z.completion.cache.shared.is._owned_file "$file" || return 1
  done

  z.file.read path="$dir/manifest" && local manifest=$REPLY
  z.completion.cache.shared._digest "$dir/result" || return 1
  z.is.eq "$manifest" "$key $REPLY"
}

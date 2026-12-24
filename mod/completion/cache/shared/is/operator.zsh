# キャッシュが現在のキーと内容ハッシュに一致するか確認する
#
# $1: キャッシュディレクトリ
# $2: キャッシュキー
# return: 0|1
#
# example:
#  # 保存済みのキーとファイルのSHA-256が一致する場合
#  z.completion.cache.shared.is._hit /tmp/z/cache key
#  # return: 0
z.completion.cache.shared.is._hit() {
  local dir=$1
  local key=$2
  local file
  for file in "$dir/result" "$dir/manifest"; do
    [[ -f "$file" && -O "$file" && ! -L "$file" ]] || return 1
  done

  local manifest=$(<"$dir/manifest")
  z.completion.cache.shared._digest "$dir/result" || return 1
  [[ "$manifest" == "$key $REPLY" ]]
}

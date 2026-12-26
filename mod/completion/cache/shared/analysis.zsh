# SHA-256を利用可能なコマンドで計算する
#
# $@: 対象ファイル（空の場合は標準入力）
# return: 0|1
#
# example:
#  print -rn abc | z.completion.cache.shared._sha256
#  # 出力: ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  -
z.completion.cache.shared._sha256() {
  if z.var.hash.has.key commands key=sha256sum; then
    command sha256sum "$@"
  elif z.var.hash.has.key commands key=shasum; then
    command shasum -a 256 "$@"
  else
    return 1
  fi
}

# インストール先とZshの版に対応する非公開キャッシュディレクトリを取得する
#
# REPLY: キャッシュディレクトリ
# return: 0|1
#
# example:
#  z.completion.cache.shared._directory
#  # REPLYの例: ~/.cache/z/completion/<SHA-256>
z.completion.cache.shared._directory() {
  z.path.real "$z_root" && local root=$REPLY
  local sum
  sum=$(z.io message="$root $ZSH_VERSION" | z.completion.cache.shared._sha256) || return 1
  z.completion.cache.shared._parse_digest "$sum" || return 1
  REPLY="${XDG_CACHE_HOME:-$HOME/.cache}/z/completion/$REPLY"
}

# ソース内容と読み込まれた関数名からキャッシュキーを取得する
#
# REPLY: SHA-256
# return: 0|1
#
# example:
#  z.completion.cache.shared._key
#  # REPLYの例: 64桁の16進文字列
z.completion.cache.shared._key() {
  setopt local_options pipefail
  z.completion.cache.build._sources
  local files=("${REPLY[@]}")
  z.int.is.positive ${#files} || return 1

  z.var.hash.keys functions
  z.arr.quote style=double "${REPLY[@]}"
  z.arr.sort "${REPLY[@]}"
  z.arr.join.line "${REPLY[@]}"
  local names=$REPLY

  local sum
  sum=$(
    {
      z.io message="$names"
      z.completion.cache.shared._sha256 "${files[@]}"
    } | z.completion.cache.shared._sha256
  ) || return 1
  z.completion.cache.shared._parse_digest "$sum"
}

# キャッシュ結果のファイル内容からSHA-256を取得する
#
# $1: 結果ファイル
# REPLY: SHA-256
# return: 0|1
#
# example:
#  z.completion.cache.shared._digest /tmp/z/job/result
#  # REPLYの例: 64桁の16進文字列
z.completion.cache.shared._digest() {
  local sum
  sum=$(z.completion.cache.shared._sha256 < "$1") || return 1
  z.completion.cache.shared._parse_digest "$sum"
}

# SHA-256コマンドの出力からダイジェストを取得する
#
# $1: SHA-256コマンドの出力
# REPLY: SHA-256
# return: 0|1
#
# example:
#  z.completion.cache.shared._parse_digest "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  -"
#  # REPLY: ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
z.completion.cache.shared._parse_digest() {
  z.str.split str="$1" delimiter=" "
  REPLY=$REPLY[1]
  z.str.is.match "$REPLY" '^[a-f0-9]{64}$'
}

# SHA-256を利用可能なコマンドで計算する
#
# $@: 対象ファイル（空の場合は標準入力）
# return: 0|1
#
# example:
#  print -rn abc | z.completion.cache.shared._sha256
#  # 出力: ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  -
z.completion.cache.shared._sha256() {
  if (( $+commands[sha256sum] )); then
    command sha256sum "$@"
  elif (( $+commands[shasum] )); then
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
  zmodload zsh/stat || return 1
  zmodload zsh/system || return 1
  zsystem supports flock || return 1

  local sum
  sum=$(print -r -- "${z_root:A}" "$ZSH_VERSION" | z.completion.cache.shared._sha256) || return 1
  local digest=${sum%% *}
  [[ $digest =~ '^[a-f0-9]{64}$' ]] || return 1

  local base="${XDG_CACHE_HOME:-$HOME/.cache}/z/completion"
  local dir="$base/$digest"
  (umask 077; command mkdir -p -- "$dir") || return 1

  local -A info
  local dir_path
  for dir_path in "$base" "$dir"; do
    [[ -d "$dir_path" && -O "$dir_path" && ! -L "$dir_path" ]] || return 1
    zstat -H info -- "$dir_path" || return 1
    (( (info[mode] & 8#77) == 0 )) || return 1
  done

  REPLY=$dir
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
  local files=(
    "${z_root}"/*.zsh(N)
    "${z_root}"/lib/**/*.zsh(N)
    "${z_root}"/mod/**/*.zsh(N)
  )
  (( ${#files} )) || return 1

  local sum
  sum=$(
    {
      print -rl -- "${(ok)functions}"
      z.completion.cache.shared._sha256 "${files[@]}"
    } | z.completion.cache.shared._sha256
  ) || return 1
  REPLY=${sum%% *}
  [[ $REPLY =~ '^[a-f0-9]{64}$' ]]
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
  REPLY=${sum%% *}
  [[ $REPLY =~ '^[a-f0-9]{64}$' ]]
}

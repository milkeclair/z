# コミットタグが有効か確認する
#
# $1: コミットタグ
# REPLY: null
# return: 0|1
#
# example:
#  z.git.commit.tag.is._valid "feat"
#  # return: 0
#  z.git.commit.tag.is._valid "invalid_tag"
#  # 出力: コミットコマンドのヘルプ
#  # return: 1
z.git.commit.tag.is._valid() {
  z.git.commit.tag._list && local tag_list="${REPLY[*]}"
  local tag=$1
  z.str.split str="$tag_list" delimiter=" "
  local -a tags=("${(@)REPLY}")

  if ! z.arr.includes target="$tag" "${tags[@]}"; then
    z.io.line
    z.git.commit.help
    return 1
  fi
}

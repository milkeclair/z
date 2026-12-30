# コミットサイクルが有効か確認する
#
# $1: コミットサイクル
# REPLY: null
# return: 0|1
#
# example:
#  z.git.commit.tdd.cycle.is._valid "red"
#  # return: 0
#  z.git.commit.tdd.cycle.is._valid "invalid_cycle"
#  # 出力: コミットコマンドのヘルプ
#  # return: 1
z.git.commit.tdd.cycle.is._valid() {
  z.git.commit.tdd.cycle._list && local cycle_list="${REPLY[*]}"
  local cycle=$1
  z.str.split str="$cycle_list" delimiter=" "
  local -a cycles=("${(@)REPLY}")

  if ! z.arr.includes target="$cycle" "${cycles[@]}"; then
    z.io.line
    z.git.commit.help
    return 1
  fi
}

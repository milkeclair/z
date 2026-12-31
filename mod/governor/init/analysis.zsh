# 起動時に参加に必要な関数だけを読み込む行を組み立てる
#
# REPLY: .zshenvに追加する行
# return: 0|1
#
# example:
#  z.governor.init._join
#  # REPLYの例（末尾）: && z.governor.join
z.governor.init._join() {
  zmodload zsh/parameter || return 1
  local -a required=(z.daemon.runtime z.governor.join)
  [[ $OSTYPE == linux* ]] && required+=(z.process.scope.systemd.enter)

  local fn file
  local -a steps=()
  for fn in "${required[@]}"; do
    file=$functions_source[$fn]
    z.file.exists "$file" || return 1
    z.str.quote "$file" || return 1
    steps+=("[[ -r $REPLY ]] && source $REPLY")
  done
  REPLY="${(j: && :)steps} && z.governor.join"
}

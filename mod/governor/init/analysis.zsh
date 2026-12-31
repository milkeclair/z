# 未読込のシェルでzを読み込み、参加する行を組み立てる
#
# REPLY: .zshenvに追加する行
# return: 0|1
#
# example:
#  z.governor.init._join
#  # REPLYの例（末尾）: && z.governor.join
z.governor.init._join() {
  z.file.exists "$z_root/mod/governor/process.zsh" || return 1
  z.str.quote "$z_root" || return 1
  local root=$REPLY
  local file=$root/mod/governor/process.zsh
  REPLY="if (( ! \$+functions[z.governor.join] )) && [[ -r $file ]]; then source $file; fi; (( \$+functions[z.governor.join] )) && z.governor.join"
}

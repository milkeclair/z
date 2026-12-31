# 条件に合うPIDを列挙する。指定なしで全件を返す
#
# $name?: 完全一致の名前
# $port?: TCP待受ポート
# $pid?: 正のPIDの指定値
# REPLY: PIDの配列
# return: 0|1
#
# example:
#  z.process.pid.list name=zsh
#  # REPLYの例: (123 456)
z.process.pid.list() {
  if z.arg.is.present "$@"; then
    z.process._pids "$@"
    return $?
  fi
  if z.str.start_with "$OSTYPE" linux; then
    local -a dirs=(/proc/<->(N/n))
    REPLY=("${dirs[@]:t}")
  else
    local output
    output=$(ps -A -o pid=) || return 1
    z.str.split str="$output" delimiter=$' \t\n'
  fi
}

# 起点のPIDから所属するscopeのパスを取得する
#
# $1: 起点のPID
# REPLY: cgroupの相対パス
# return: 0|1
#
# example:
#  z.process.scope.systemd._path 123
#  # REPLYの例: /user.slice/user-1000.slice/user@1000.service/app.slice/z-shell-123.scope
z.process.scope.systemd._path() {
  local group
  IFS= read -r group < /proc/$1/cgroup || return 1
  [[ $group == 0::*/z-shell-"$1".scope ]] || return 1
  REPLY=${group#0::}
}

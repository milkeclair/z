# ユーザーのsystemdへscope操作を要求する
#
# $1: メソッド名
# $@?: シグネチャと引数
# REPLY: null
# return: 0|1
#
# example:
#  z.process.scope.systemd._call ListUnits
#  # systemdに接続できた場合のreturn: 0
z.process.scope.systemd._call() {
  command busctl --user --timeout=2s call org.freedesktop.systemd1 /org/freedesktop/systemd1 org.freedesktop.systemd1.Manager "$@" >/dev/null
}

# 移動先が現在のプロセスに反映されるまで待つ
#
# $1: scope名
# REPLY: null
# return: 0|1
#
# example:
#  z.process.scope.systemd._await z-shell-123.scope
#  # 参加済みの場合のreturn: 0
z.process.scope.systemd._await() {
  local group
  repeat 100; do
    IFS= read -r group < /proc/self/cgroup || return 1
    [[ $group == 0::*/"$1" ]] && return 0
    sleep 0.01
  done
  return 1
}

# 現在のプロセスを指定sliceの新規scopeへ移す
#
# $1: slice名
# REPLY: null
# return: 0|1
#
# example:
#  z.process.scope.systemd._create app.slice
#  # 結果: 現在のプロセスをapp.sliceに配置する
z.process.scope.systemd._create() {
  local pid=$sysparams[pid] slice=$1
  local unit="z-shell-$pid.scope"
  z.process.scope.systemd._call StartTransientUnit 'ssa(sv)a(sa(sv))' "$unit" fail 3 Delegate b true PIDs au 1 "$pid" Slice s "$slice" 0 || return 1
  z.process.scope.systemd._await "$unit" || return 1
}

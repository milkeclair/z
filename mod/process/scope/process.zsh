# 現在のプロセスを新しいscopeの起点にする
#
# $slice?: systemdの配置先（既定 app.slice）
# REPLY: 起点のPID
# return: 0|1
#
# example:
#  (z.process.scope.create && print "$REPLY")
#  # 出力例: 1234
z.process.scope.create() {
  zmodload zsh/system || return 1
  local pid=$sysparams[pid]
  if z.str.start_with "$OSTYPE" linux; then
    z.arg.named slice "$@" default=app.slice && local slice=$REPLY
    z.process.scope.systemd._create "$slice" || return 1
  elif ! z.str.start_with "$OSTYPE" darwin; then
    return 1
  fi
  typeset -gx Z_PROCESS_SCOPE_PID=$pid
  REPLY=$pid
}

# 現在のプロセスを指定した起点のscopeに参加させる
#
# $pid: 起点のPID
# REPLY: 起点のPID
# return: 0|1
#
# example:
#  z.process.scope.join pid=1234
#  # 起点が1234の場合のREPLY: 1234
z.process.scope.join() {
  z.str.start_with "$1" "pid=" || return 1
  z.process._pids "$@" || return 1
  local root=$REPLY[1]
  zmodload zsh/system || return 1
  if z.str.start_with "$OSTYPE" linux; then
    local unit="z-shell-$root.scope"
    z.process.scope.systemd._path "$root" || return 1
    local target=$REPLY
    local current
    IFS= read -r current < /proc/self/cgroup || return 1
    if z.is.not.eq "$current" "0::$target"; then
      z.process.scope.systemd._call AttachProcessesToUnit ssau "$unit" "" 1 "$sysparams[pid]" || return 1
      z.process.scope.systemd._await "$unit" || return 1
    fi
  elif z.str.start_with "$OSTYPE" darwin; then
    z.process.scope.list pid=$root || return 1
    z.arr.includes target=$sysparams[pid] "${REPLY[@]}" || return 1
  else
    return 1
  fi
  typeset -gx Z_PROCESS_SCOPE_PID=$root
  REPLY=$root
}

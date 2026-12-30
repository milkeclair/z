# 起点が生存するscopeの所属PIDを列挙する
#
# $pid: 起点のPID
# REPLY: PIDの配列
# return: 0|1
#
# example:
#  z.process.scope.list pid=1234
#  # REPLYの例: (1234 1235)
z.process.scope.list() {
  [[ $1 == pid=* ]] || return 1
  z.process._pids "$@" || return 1
  local root=$REPLY[1]
  if [[ $OSTYPE == linux* ]]; then
    z.process.scope.systemd._path "$root" || return 1
    local members
    members=$(</sys/fs/cgroup$REPLY/cgroup.procs) || return 1
    REPLY=(${=members})
    return 0
  fi
  [[ $OSTYPE == darwin* ]] || return 1
  local listing pid parent
  listing=$(ps -U "$EUID" -o pid= -o ppid=) || return 1
  local -A children
  local found=false
  while read -r pid parent; do
    [[ $pid == <-> && $parent == <-> ]] || continue
    [[ $pid == $root ]] && found=true
    children[$parent]+=" $pid"
  done <<< "$listing"
  [[ $found == true ]] || return 1
  local -a members=("$root")
  local i=1
  while (( i <= $#members )); do
    pid=$members[i]
    members+=(${=children[$pid]})
    (( ++i ))
  done
  REPLY=("${members[@]}")
}

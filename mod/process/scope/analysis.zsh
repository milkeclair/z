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
  z.str.start_with "$1" "pid=" || return 1
  z.process._pids "$@" || return 1
  local root=$REPLY[1]
  if z.str.start_with "$OSTYPE" linux; then
    z.process.scope.systemd._path "$root" || return 1
    local file="/sys/fs/cgroup$REPLY/cgroup.procs"
    z.file.exists "$file" || return 1
    z.file.read path="$file" || return 1
    z.str.split.line "$REPLY" empty=drop
    return 0
  fi
  z.str.start_with "$OSTYPE" darwin || return 1
  local listing pid parent
  listing=$(ps -U "$EUID" -o pid= -o ppid=) || return 1
  local -A children
  local found=false
  while read -r pid parent; do
    z.int.is.match "$pid" && z.int.is.match "$parent" || continue
    z.is.eq "$pid" "$root" && found=true
    children[$parent]+=" $pid"
  done <<< "$listing"
  z.is.true "$found" || return 1
  local -a members=("$root")
  local i=1
  while z.int.is.lteq "$i" "${#members}"; do
    pid=$members[i]
    members+=(${=children[$pid]})
    (( ++i ))
  done
  REPLY=("${members[@]}")
}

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
  local -A requested=("$root" "")
  z.process.scope.sample roots=requested || return 1
  local -a members=()
  local row pid
  for row in "${REPLY[@]}"; do
    read -r root pid _ <<< "$row"
    members+=("$pid")
  done
  REPLY=("${members[@]}")
  z.arg.is.present "${members[@]}"
}

# 複数の起点と子孫の使用量を一度のpsで取得する
#
# $roots: 起点PIDから開始時刻への連想配列名。空の時刻はPIDのみで照合
# $exclude?: 除外する部分木の起点PIDをキーとする連想配列名
# REPLY: 起点PID、PID、累積CPU時間（マイクロ秒）、RSS（バイト）、開始時刻の行
# return: 0|1
#
# example:
#  local -A shells=(123 "")
#  z.process.scope.sample roots=shells
#  # REPLYの例: ("123 123 500000 102400 Wed Dec 30 13:14:15 2026")
z.process.scope.sample() {
  z.arg.named roots "$@" && local root_name=$REPLY
  z.arg.named exclude "$@" && local exclude_name=$REPLY
  z.var.exists "$root_name" || return 1
  z.hash.entries "$root_name"
  local -A starts=("${REPLY[@]}")
  z.hash.count starts
  if z.int.is.zero "$REPLY"; then
    REPLY=()
    return 0
  fi
  local -A omitted=()
  local pid
  if z.is.not.null "$exclude_name"; then
    z.var.exists "$exclude_name" || return 1
    z.hash.keys "$exclude_name"
    for pid in "${REPLY[@]}"; do omitted[$pid]=true; done
  fi

  local listing row parent cpu rss stamp root
  local -A children rows micros
  local -a fields members result
  listing=$(LC_ALL=C ps -U "$EUID" -o pid= -o ppid= -o time= -o rss= -o lstart=) || return 1
  z.str.split.line "$listing" empty=drop
  for row in "${REPLY[@]}"; do
    fields=(${=row})
    pid=$fields[1]
    parent=$fields[2]
    [[ $pid == <1-> && $parent == <-> ]] || continue
    children[$parent]+=" $pid"
    rows[$pid]=$row
  done

  z.hash.keys starts
  for root in "${REPLY[@]}"; do
    read -r pid parent cpu rss stamp <<< "$rows[$root]"
    if z.is.null "$stamp" || { z.is.not.null "$starts[$root]" && z.is.not.eq "$starts[$root]" "$stamp"; }; then
      unset "starts[$root]"
    else
      starts[$root]=$stamp
    fi
  done

  local -i i
  z.hash.keys starts
  for root in "${REPLY[@]}"; do
    members=("$root")
    i=1
    while z.int.is.lteq "$i" ${#members}; do
      pid=$members[i]
      (( ++i ))
      z.is.true "$omitted[$pid]" && continue
      if z.is.not.eq "$pid" "$root" && z.is.not.null "$starts[$pid]"; then
        continue
      fi
      read -r pid parent cpu rss stamp <<< "$rows[$pid]"
      z.int.is.match "$rss" && z.is.not.null "$stamp" || continue
      # 待機中の親子では同一のCPU時間が多いため、変換結果はこの観測内で共有する。
      if z.is.null "$micros[$cpu]"; then
        z.process.adapter._micros "$cpu" || continue
        micros[$cpu]=$REPLY
      fi
      result+=("$root $pid $micros[$cpu] $(( rss * 1024 )) $stamp")
      members+=(${=children[$pid]})
    done
  done
  REPLY=("${result[@]}")
}

# 初回の観測で既に低い優先度のプロセスを記録し、再適用時もその判断を保つ
#
# $1: 起点PID
# $2: 配分の分母（0で解除）
# REPLY: PID、操作対象かどうか、開始時刻の行
# return: 0|1
#
# example:
#  z.governor.adapter.taskpolicy._targets 123 2
#  # REPLYの例: ("123 true Wed Dec 30 13:14:15 2026")
z.governor.adapter.taskpolicy._targets() {
  local id=$1 share=$2 file=$zgov_dir/throttled.$1
  local pid managed stamp parent
  local -A saved=() selected=()
  local -a rows=()

  if z.file.exists "$file"; then
    while read -r pid managed stamp; do
      z.int.is.positive "$pid" && z.arr.includes target="$managed" true false && z.is.not.null "$stamp" || return 1
      saved[$pid]=$stamp
      selected[$pid]=$managed
    done < "$file"
  fi

  # メンバーは親から子の順。初回から低優先度だった親の子には解除を引き継がない。
  z.hash.keys saved
  z.arr.unique ${=zgov_members[$id]} "${REPLY[@]}"
  local -a members=("${REPLY[@]}")
  for pid in "${members[@]}"; do
    stamp=$zgov_stamp[$pid]
    # 起点の終了後に残った子も、解除直前に保存済みの開始時刻を照合する。
    if z.is.null "$stamp" && z.int.is.zero "$share"; then
      stamp=$saved[$pid]
    fi
    if z.is.null "$stamp"; then
      kill -0 "$pid" 2>/dev/null && return 1
      continue
    fi
    if z.hash.has.key saved key="$pid"; then
      if z.is.not.eq "$stamp" "$saved[$pid]"; then
        unset "selected[$pid]"
        continue
      fi
    elif z.int.is.lteq "$zgov_priority[$pid]" 4; then
      parent=$zgov_parent[$pid]
      selected[$pid]=false
      if z.hash.has.key saved key="$id" && z.is.true "$selected[$parent]"; then
        selected[$pid]=true
      fi
    elif z.int.is.zero "$share"; then
      continue
    else
      selected[$pid]=true
    fi
    rows+=("$pid $selected[$pid] $stamp")
  done
  REPLY=("${rows[@]}")
}

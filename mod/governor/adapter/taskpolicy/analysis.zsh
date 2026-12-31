# 制限したPIDと現在の子孫を、開始時刻と対にして返す
#
# $1: 起点PID
# REPLY: PIDと開始時刻の行
# return: 0|1
#
# example:
#  z.governor.adapter.taskpolicy._targets 123
#  # REPLYの例: ("123 Wed Dec 30 13:14:15 2026")
z.governor.adapter.taskpolicy._targets() {
  local id=$1 file=$zgov_dir/throttled.$1
  local pid stamp
  local -A targets=()
  local -a rows=()
  if z.file.exists "$file"; then
    while read -r pid stamp; do
      z.int.is.positive "$pid" && z.is.not.null "$stamp" || return 1
      targets[$pid]=$stamp
    done < "$file"
  fi

  # 同じ番号の別の起点には以前の解除要求を引き継がない。
  if z.is.null "$targets[$id]" || z.is.eq "$targets[$id]" "$zgov_stamp[$id]"; then
    for pid in ${=zgov_members[$id]}; do
      z.is.not.null "$zgov_stamp[$pid]" || return 1
      targets[$pid]=$zgov_stamp[$pid]
    done
  fi
  z.hash.keys targets
  for pid in "${REPLY[@]}"; do
    rows+=("$pid $targets[$pid]")
  done
  REPLY=("${rows[@]}")
}

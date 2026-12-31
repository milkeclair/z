# 高負荷を検知した順に並べ、30秒ごとに先頭を交代する
#
# $1: 現在時刻（秒）
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.regulate._order 12345
#  # 結果: 交代時刻を過ぎた先頭を末尾へ移す
z.governor.regulate._order() {
  local now=$1 id old=$zgov_queue[1]
  local -a next=()
  for id in "${zgov_queue[@]}"; do
    if z.hash.has.key zgov_time key="$id" && z.int.is.lt "${zgov_cold[$id]:-0}" 5; then
      next+=("$id")
    fi
  done
  z.hash.keys zgov_time
  z.arr.sort.numeric "${REPLY[@]}" || return 1
  for id in "${REPLY[@]}"; do
    if z.int.is.gteq "${zgov_hot[$id]:-0}" 3 && z.arr.excludes target="$id" "${next[@]}"; then
      next+=("$id")
    fi
  done
  if z.is.not.eq "$old" "$next[1]" || z.int.is.lt ${#next} 2; then
    zgov_turn=$now
  elif z.int.is.gteq $(( now - zgov_turn )) 30; then
    shift next
    next+=("$old")
    zgov_turn=$now
  fi
  zgov_queue=("${next[@]}")
}

# 先頭は2口、後続は1口として配分する
#
# $1: 測定中の場合は1
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.regulate._apply 0
#  # 結果: 競合しなくなったscopeの上限を解除する
z.governor.regulate._apply() {
  local id share failed=false
  z.hash.keys zgov_time
  for id in "${REPLY[@]}"; do
    share=0
    if z.int.is.positive "$1"; then
      share=$(( $#zgov_queue + 2 ))
    elif z.arr.includes target="$id" "${zgov_queue[@]}"; then
      if z.int.is.positive "$zgov_pressure"; then
        share=$(( $#zgov_queue + 2 ))
      elif z.is.not.eq "$id" "$zgov_queue[1]"; then
        share=$(( $#zgov_queue + 1 ))
      fi
    fi
    if z.int.is.not.eq "${zgov_share[$id]:-0}" "$share"; then
      if z.governor.adapter._limit "$id" "$share"; then
        zgov_share[$id]=$share
      else
        # 部分的に反映された制限も次の観測で再設定または解除する。
        zgov_share[$id]=-1
        failed=true
      fi
    fi
  done
  z.is.false "$failed"
}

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
  local id share weight failed=false
  z.arr.count "${zgov_queue[@]}"
  local count=$REPLY
  z.hash.keys zgov_time
  for id in "${REPLY[@]}"; do
    share=0
    weight=100
    if z.int.is.positive "$1"; then
      share=$(( count + 2 ))
    elif z.int.is.eq "$count" 1 && z.is.eq "$id" "$zgov_queue[1]" && z.governor.adapter._soft_limit; then
      share=1
    elif z.int.is.gt "$count" 1 && z.arr.includes target="$id" "${zgov_queue[@]}"; then
      if z.is.eq "$id" "$zgov_queue[1]"; then
        weight=200
      else
        share=$(( count + 1 ))
      fi
    fi

    if z.int.is.eq "${zgov_share[$id]:-0}" "$share" && z.int.is.eq "${zgov_weight[$id]:-100}" "$weight"; then
      continue
    fi
    if z.governor.adapter._limit "$id" "$share" "$weight"; then
      zgov_share[$id]=$share
      zgov_weight[$id]=$weight
    else
      zgov_share[$id]=-1
      failed=true
    fi
  done
  z.is.false "$failed"
}

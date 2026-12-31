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
    if [[ -n ${zgov_time[$id]} ]] && (( zgov_cold[$id] < 5 )); then
      next+=("$id")
    fi
  done
  for id in ${(onk)zgov_time}; do
    if (( zgov_hot[$id] >= 3 && ! ${next[(Ie)$id]} )); then
      next+=("$id")
    fi
  done
  if [[ $old != $next[1] ]] || (( $#next < 2 )); then
    zgov_turn=$now
  elif (( now - zgov_turn >= 30 )); then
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
  for id in ${(k)zgov_time}; do
    share=0
    if (( $1 || ( zgov_pressure && ${zgov_queue[(Ie)$id]} ) )); then
      share=$(( $#zgov_queue + 2 ))
    elif (( ${zgov_queue[(Ie)$id]} > 1 )); then
      share=$(( $#zgov_queue + 1 ))
    fi
    if (( zgov_share[$id] != share )); then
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

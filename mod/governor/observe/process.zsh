# CPU時間の増分を測り、負荷の継続回数を更新する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.observe._tick
#  # 結果: 3回連続で高負荷になったscopeを待ち列に加える
z.governor.observe._tick() {
  z.hash.entries zgov_time
  local -A previous=("${REPLY[@]}")
  zgov_time=()
  zgov_rss=()
  z.governor.adapter._observe || return 1
  local id
  local -i bytes=0
  local rss
  z.hash.values zgov_rss
  for rss in "${REPLY[@]}"; do (( bytes += rss )); done
  zgov_pressure=$(( bytes * 100 >= zgov_memory * Z_GOVERNOR_MEMORY ))
  local now=$EPOCHREALTIME
  local -F seconds=$(( now - zgov_last ))
  zgov_last=$now
  (( seconds > 0 )) || return 1
  z.hash.keys previous
  for id in "${REPLY[@]}"; do
    if z.hash.has.not.key zgov_time key="$id"; then
      unset "zgov_hot[$id]" "zgov_cold[$id]" "zgov_share[$id]" "zgov_weight[$id]" "zgov_pct[$id]"
      rm -f -- "$zgov_dir/cwd.$id"
    fi
  done
  local value divisor
  local -A usage=()
  local -F used threshold
  z.hash.keys zgov_time
  local -a ids=("${REPLY[@]}")
  for id in "${ids[@]}"; do
    used=$(( (zgov_time[$id] - ${previous[$id]:-$zgov_time[$id]}) / seconds / 1000000.0 ))
    (( used < 0 )) && used=0
    printf -v value '%.2f' $(( used * 100 / zgov_cpus ))
    zgov_pct[$id]=$value
    usage[$id]=$used
  done
  if z.governor.adapter._pressure; then zgov_pressure=1; fi
  for id in "${ids[@]}"; do
    used=$usage[$id]
    # 抑制された処理が上限まで使っている間は軽負荷とみなさない。
    threshold=0.5
    divisor=${zgov_share[$id]:-0}
    if z.int.is.positive "$zgov_pressure" && z.int.is.zero "$divisor"; then
      divisor=1
    fi
    if z.int.is.positive "$divisor"; then
      local -F cap=$(( zgov_cpus * Z_GOVERNOR_CPU / 100.0 / divisor ))
      (( cap < 1 )) && threshold=$(( cap / 2 ))
    fi
    if (( used >= threshold )); then
      (( ++zgov_hot[$id] ))
      zgov_cold[$id]=0
    elif (( used < threshold / 2 )); then
      (( ++zgov_cold[$id] ))
      zgov_hot[$id]=0
    else
      zgov_cold[$id]=0
      zgov_hot[$id]=0
    fi
  done
  z.governor.regulate._order "$EPOCHSECONDS"
}

# 表示用の計測結果を一括更新する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.observe._publish
#  # 結果: governor.statsを更新する
z.governor.observe._publish() {
  local id state
  local -a rows=("$Z_GOVERNOR_CPU $Z_GOVERNOR_MEMORY $zgov_memory ${#zgov_queue}")
  z.hash.keys zgov_time
  z.arr.sort.numeric "${REPLY[@]}" || return 1
  for id in "${REPLY[@]}"; do
    state=active
    if z.int.is.positive "${zgov_share[$id]:-0}"; then
      state=throttled
    elif z.arr.includes target="$id" "${zgov_queue[@]}"; then
      state=heavy
    elif (( zgov_pct[$id] < 0.1 )); then
      state=idle
    fi
    rows+=("$id $zgov_pct[$id] $zgov_rss[$id] $state")
  done
  z.arr.join.line "${rows[@]}"
  z.file.write path="$zgov_dir/governor.stats.tmp" content="$REPLY"$'\n' || return 1
  mv -f -- "$zgov_dir/governor.stats.tmp" "$zgov_dir/governor.stats"
}

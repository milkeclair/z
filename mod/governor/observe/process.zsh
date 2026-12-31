# CPU時間の増分を測り、負荷の継続回数を更新する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.observe._tick
#  # 結果: 3回連続で高負荷になったscopeを待ち列に加える
z.governor.observe._tick() {
  local -A previous=("${(@kv)zgov_time}")
  zgov_time=()
  zgov_rss=()
  z.governor.adapter._observe || return 1
  local id
  local -i bytes=0
  for id in ${(k)zgov_rss}; do (( bytes += zgov_rss[$id] )); done
  zgov_pressure=$(( bytes * 100 >= zgov_memory * Z_GOVERNOR_MEMORY ))
  local now=$EPOCHREALTIME
  local -F seconds=$(( now - zgov_last ))
  zgov_last=$now
  (( seconds > 0 )) || return 1
  for id in ${(k)previous}; do
    if [[ -z ${zgov_time[$id]} ]]; then
      unset "zgov_hot[$id]" "zgov_cold[$id]" "zgov_share[$id]" "zgov_pct[$id]"
      rm -f -- "$zgov_dir/cwd.$id"
    fi
  done
  local value
  local -F used threshold
  for id in ${(k)zgov_time}; do
    used=$(( (zgov_time[$id] - ${previous[$id]:-$zgov_time[$id]}) / seconds / 1000000.0 ))
    (( used < 0 )) && used=0
    printf -v value '%.2f' $(( used * 100 / zgov_cpus ))
    zgov_pct[$id]=$value
    # 抑制された処理が上限まで使っている間は軽負荷とみなさない。
    threshold=0.5
    if (( zgov_share[$id] > 0 )); then
      local -F cap=$(( zgov_cpus * Z_GOVERNOR_CPU / 100.0 / zgov_share[$id] ))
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
  if z.governor.adapter._pressure; then zgov_pressure=1; fi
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
  {
    print -r -- "$Z_GOVERNOR_CPU $Z_GOVERNOR_MEMORY $zgov_memory"
    for id in ${(onk)zgov_time}; do
      state=active
      if (( zgov_share[$id] > 0 )); then
        state=throttled
      elif (( ${zgov_queue[(Ie)$id]} )); then
        state=heavy
      elif (( zgov_pct[$id] < 0.1 )); then
        state=idle
      fi
      print -r -- "$id $zgov_pct[$id] $zgov_rss[$id] $state"
    done
  } >| "$zgov_dir/governor.stats.tmp" || return 1
  mv -f -- "$zgov_dir/governor.stats.tmp" "$zgov_dir/governor.stats"
}

# macOSのCPU数とメモリ容量を取得する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.taskpolicy._init
#  # 結果: zgov_cpusとzgov_memoryを設定する
z.governor.adapter.taskpolicy._init() {
  (( $+commands[taskpolicy] )) || return 1
  zgov_cpus=$(sysctl -n hw.logicalcpu) || return 1
  zgov_memory=$(sysctl -n hw.memsize) || return 1
  (( zgov_cpus > 0 && zgov_memory > 0 )) || return 1
  z.governor.adapter.taskpolicy._release
}

# 対象シェルのバックグラウンド優先度を切り替える
#
# $1: 起点のPID
# $2: 配分の分母（0で解除）
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.taskpolicy._limit 123 3
#  # 結果: 123とその子孫の優先度を下げる
z.governor.adapter.taskpolicy._limit() {
  local id=$1 marker=$zgov_dir/throttled.$1
  local pid stamp parent external active row failed=0
  local -A saved owned
  if [[ -f $marker ]]; then
    while read -r pid stamp active; do
      [[ $pid == <1-> && $stamp == <->.<-> && $active == [01] ]] || return 1
      saved[$pid]=$stamp
      owned[$pid]=$active
    done < "$marker"
  elif (( !$2 )); then
    return 0
  fi

  # 親から子への順序を維持し、起点終了後も記録済みのPIDを照合する。
  local -aU pids=(${=zgov_members[$id]} ${(k)saved})
  local -a changes records
  local -A seen inherited
  z.governor.adapter.taskpolicy._snapshot "${pids[@]}" || return 1
  for row in "${REPLY[@]}"; do
    read -r pid stamp parent external <<< "$row"
    [[ $pid == <1-> ]] || continue
    seen[$pid]=1
    if [[ ${saved[$pid]} == "$stamp" ]]; then
      active=${owned[$pid]}
    elif [[ -n ${saved[$pid]} || -z ${zgov_stamp[$pid]} ]]; then
      continue
    elif (( external )); then
      # 制限開始後に生まれた子だけが、親の外部指定を引き継ぐ。
      active=${inherited[$parent]:-0}
    elif (( $2 )); then
      active=1
    else
      continue
    fi
    records+=("$pid $stamp $active")
    (( active )) || continue
    (( external )) && inherited[$pid]=1
    if (( ($2 && !external) || (!$2 && external) )); then
      changes+=("$pid")
    fi
  done
  for pid in "${pids[@]}"; do
    if [[ -z ${seen[$pid]} ]] && kill -0 "$pid" 2>/dev/null; then
      return 1
    fi
  done

  local flag=-B
  if (( $2 )); then
    flag=-b
    # 操作直後に異常終了しても、次の任期で復旧できるよう先に保存する。
    (( $#records )) || return 1
    print -rl -- "${records[@]}" >| "$marker.tmp" && mv -f -- "$marker.tmp" "$marker" || return 1
  fi
  for pid in "${changes[@]}"; do
    if ! z.process.started pid=$pid 2>/dev/null; then
      kill -0 "$pid" 2>/dev/null && failed=1
      continue
    fi
    if [[ -z ${zgov_stamp[$pid]} ]]; then
      failed=1
      continue
    fi
    [[ $REPLY == "${zgov_stamp[$pid]}" ]] || continue
    command taskpolicy "$flag" -p "$pid" 2>/dev/null || failed=1
  done
  if [[ $flag == -B && $failed == 0 ]]; then
    rm -f -- "$marker" || return 1
  fi
  return $failed
}

# 抑制していたシェルと子孫の外部優先度指定を解除する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.taskpolicy._release
#  # 結果: 抑制対象を通常の優先度に戻す
z.governor.adapter.taskpolicy._release() {
  local -A zgov_members zgov_stamp zgov_time zgov_rss
  local marker id failed=0
  local -a markers=("$zgov_dir"/throttled.<->(N))
  (( $#markers )) || return 0
  z.governor.adapter.taskpolicy._observe || return 1
  for marker in "${markers[@]}"; do
    id=${marker:e}
    z.governor.adapter.taskpolicy._limit "$id" 0 || failed=1
  done
  return $failed
}

# psを一度実行して起点ごとに子孫のCPU時間と常駐メモリを合算する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.taskpolicy._observe
#  # 結果: zgov_time、zgov_rssと所属PIDを更新する
z.governor.adapter.taskpolicy._observe() {
  local zgov_bench="" zgov_broker=""
  z.daemon.identify "$zgov_dir/bench" && zgov_bench=$REPLY
  z.daemon.identify "$zgov_dir/broker" && zgov_broker=$REPLY
  # psの取得後に参加した起点は、次の観測で照合する。
  local -a registrations=("$zgov_dir"/shell.<->(N))
  local listing
  listing=$(LC_ALL=C ps -U "$EUID" -o pid= -o ppid= -o time= -o rss= -o lstart=) || return 1
  local pid parent cpu rss stamp root file part micros_value
  local -a members parts
  local -A children micros bytes roots excluded
  local -F seconds
  zgov_members=()
  zgov_stamp=()
  while read -r pid parent cpu rss stamp; do
    [[ $pid == <1-> && $parent == <-> && $rss == <-> ]] || continue
    children[$parent]+=" $pid"
    zgov_stamp[$pid]=$stamp
    parts=("${(@s/:/)cpu}")
    seconds=0
    for part in "${parts[@]}"; do seconds=$(( seconds * 60 + part )); done
    printf -v micros_value '%.0f' $(( seconds * 1000000 ))
    micros[$pid]=$micros_value
    bytes[$pid]=$(( rss * 1024 ))
  done <<< "$listing"
  for file in "${registrations[@]}"; do
    root=${file:e}
    if read -r stamp < "$file" && [[ -n $stamp && $stamp == "${zgov_stamp[$root]}" ]]; then
      roots[$root]=1
    else
      rm -f -- "$file"
    fi
  done
  local daemon
  for daemon in "$zgov_dir"/*@*.pid(N); do
    if [[ $daemon:t != governor@default.pid ]] && z.daemon.identify "$daemon:r"; then excluded[$REPLY]=1; fi
  done
  local -i i
  for root in ${(k)roots}; do
    members=("$root")
    i=1
    while (( i <= $#members )); do
      pid=$members[i]
      (( ++i ))
      [[ $pid == $root || -z ${roots[$pid]} ]] || continue
      [[ $pid != $$ && $pid != $zgov_bench && $pid != $zgov_broker && -z ${excluded[$pid]} ]] || continue
      zgov_members[$root]+=" $pid"
      (( zgov_time[$root] += micros[$pid] ))
      (( zgov_rss[$root] += bytes[$pid] ))
      members+=(${=children[$pid]})
    done
  done
  return 0
}

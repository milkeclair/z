# macOSのCPU数とメモリ容量を取得する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.taskpolicy._init
#  # 結果: zgov_cpusとzgov_memoryを設定する
z.governor.adapter.taskpolicy._init() {
  z.hash.has.key commands key=taskpolicy || return 1
  zgov_cpus=$(sysctl -n hw.logicalcpu) || return 1
  zgov_memory=$(sysctl -n hw.memsize) || return 1
  z.int.is.positive "$zgov_cpus" && z.int.is.positive "$zgov_memory" || return 1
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
  local id=$1 marker=$zgov_dir/throttled.$1 flag=-B
  if z.int.is.zero "$2" && z.file.not.exists "$marker"; then
    return 0
  fi

  z.governor.adapter.taskpolicy._targets "$id" "$2" || return 1
  local -a rows=("${REPLY[@]}")
  if z.int.is.positive "$2"; then
    z.arg.is.present "${rows[@]}" || return 1
    flag=-b
    z.arr.join.line "${rows[@]}"
    z.file.write path="$marker.tmp" content="$REPLY"$'\n' || return 1
    mv -f -- "$marker.tmp" "$marker" || return 1
  fi

  local row pid managed stamp failed=false
  for row in "${rows[@]}"; do
    read -r pid managed stamp <<< "$row"
    z.is.true "$managed" || continue
    if ! z.process.started pid="$pid" 2>/dev/null; then
      kill -0 "$pid" 2>/dev/null && failed=true
      continue
    fi
    z.is.eq "$REPLY" "$stamp" || continue
    command taskpolicy "$flag" -p "$pid" 2>/dev/null || failed=true
  done
  z.is.true "$failed" && return 1
  if z.is.eq "$flag" -B; then
    rm -f -- "$marker" || return 1
  fi
  return 0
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
  local -A zgov_members zgov_stamp zgov_time zgov_rss zgov_priority zgov_parent
  local marker id failed=0
  local -a markers=("$zgov_dir"/throttled.<->(N))
  z.arg.is.present "${markers[@]}" || return 0
  z.governor.adapter.taskpolicy._observe || return 1
  for marker in "${markers[@]}"; do
    z.path.ext "$marker" && id=$REPLY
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
  local -A excluded=()
  local daemon
  local Z_DAEMON_DIR=$zgov_dir
  z.daemon.pid.list || return 1
  for daemon in "${REPLY[@]}"; do
    excluded[$daemon]=true
  done
  z.governor.bench._pid "$zgov_dir" && excluded[$REPLY]=true
  # psの取得後に参加した起点は、次の観測で照合する。
  local -a registrations=("$zgov_dir"/shell.<->(N))
  local listing
  listing=$(LC_ALL=C ps -U "$EUID" -o pid= -o ppid= -o time= -o rss= -o pri= -o lstart=) || return 1
  local pid parent stamp root file part micros_value row cpu rss priority registered
  local -a members fields
  local -A children rows roots
  local -F seconds
  zgov_members=()
  zgov_stamp=()
  zgov_priority=()
  zgov_parent=()

  # 全件では親子関係だけを索引化し、時刻と使用量は対象の行から読む。
  z.str.split.line "$listing" empty=drop
  for row in "${REPLY[@]}"; do
    fields=(${=row})
    pid=$fields[1]
    parent=$fields[2]
    # 対象外も含む全行で毎秒行うため、psの数値列はここでまとめて照合する。
    [[ $pid == <1-> && $parent == <-> ]] || continue
    children[$parent]+=" $pid"
    rows[$pid]=$row
  done
  for file in "${registrations[@]}"; do
    z.path.ext "$file" && root=$REPLY
    read -r pid parent cpu rss priority stamp <<< "$rows[$root]"
    read -r registered < "$file" || continue
    if z.is.not.null "$stamp" && z.is.eq "$stamp" "$registered"; then
      roots[$root]=1
    else
      rm -f -- "$file"
    fi
  done
  local -i i
  z.hash.keys roots
  for root in "${REPLY[@]}"; do
    members=("$root")
    i=1
    while z.int.is.lteq "$i" ${#members}; do
      pid=$members[i]
      (( ++i ))
      z.is.eq "$pid" "$root" || z.is.null "$roots[$pid]" || continue
      z.is.not.eq "$pid" "$$" && z.is.null "$excluded[$pid]" || continue
      read -r pid parent cpu rss priority stamp <<< "$rows[$pid]"
      z.int.is.match "$rss" && z.int.is.match "$priority" && z.is.not.null "$stamp" || continue
      zgov_members[$root]+=" $pid"
      zgov_stamp[$pid]=$stamp
      zgov_priority[$pid]=$priority
      zgov_parent[$pid]=$parent
      z.str.split str="$cpu" delimiter=:
      seconds=0
      for part in "${REPLY[@]}"; do seconds=$(( seconds * 60 + part )); done
      printf -v micros_value '%.0f' $(( seconds * 1000000 ))
      (( zgov_time[$root] += micros_value ))
      (( zgov_rss[$root] += rss * 1024 ))
      members+=(${=children[$pid]})
    done
  done
  return 0
}

# 管理中の親がいれば引き継ぎ、いなければ起点を登録する
#
# $1: 実行ディレクトリ
# REPLY: 起点PID
# return: 0|1
#
# example:
#  z.governor.adapter.taskpolicy._join /tmp/run
#  # 親の起点を引き継いだ場合のREPLYの例: 123
z.governor.adapter.taskpolicy._join() {
  local dir=$1 root=$Z_PROCESS_SCOPE_PID
  if z.int.is.positive "$root" && z.file.exists "$dir/shell.$root"; then
    local registered
    if read -r registered < "$dir/shell.$root" && z.process.started pid="$root" 2>/dev/null && z.is.eq "$registered" "$REPLY"; then
      REPLY=$root
      return 0
    fi
  fi
  root=$sysparams[pid]
  z.process.started pid="$root" || return 1
  z.file.write path="$dir/shell.$root" content="$REPLY"$'\n' || return 1
  REPLY=$root
}

# 測定用サブシェルに継承された背景指定を外す
#
# REPLY: 測定プロセスのPID
# return: 0|1
#
# example:
#  (z.governor.adapter.taskpolicy._bench)
#  # 結果: サブシェルを通常の優先度で実行する
z.governor.adapter.taskpolicy._bench() {
  z.process.scope.create || return 1
  taskpolicy -B -p "$REPLY"
}

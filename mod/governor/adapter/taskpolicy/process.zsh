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

  z.governor.adapter.taskpolicy._targets "$id" || return 1
  local -a rows=("${REPLY[@]}")
  if z.int.is.positive "$2"; then
    z.arg.is.present "${rows[@]}" || return 1
    flag=-b
    z.arr.join.line "${rows[@]}"
    z.file.write path="$marker.tmp" content="$REPLY"$'\n' || return 1
    mv -f -- "$marker.tmp" "$marker" || return 1
  fi

  local row pid stamp failed=false
  for row in "${rows[@]}"; do
    read -r pid stamp <<< "$row"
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
  local -A zgov_members zgov_stamp zgov_time zgov_rss zgov_ticks zgov_share
  local -a markers=("$zgov_dir"/throttled.<->(N))
  z.arg.is.present "${markers[@]}" || return 0
  z.governor.adapter.taskpolicy._observe || return 1
  local marker failed=0
  for marker in "${markers[@]}"; do
    z.path.ext "$marker"
    z.governor.adapter.taskpolicy._limit "$REPLY" 0 || failed=1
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
  local Z_DAEMON_DIR=$zgov_dir
  local -A excluded=() registered=() ticks=() totals=()
  local file root pid stamp row cpu rss identity delta
  z.daemon.pid.list || return 1
  for pid in "${REPLY[@]}"; do
    excluded[$pid]=true
  done
  excluded[$$]=true
  z.governor.bench._pid "$zgov_dir" && excluded[$REPLY]=true

  # psの取得中に追加された登録は次回照合する。
  for file in "$zgov_dir"/shell.<->(N); do
    z.path.ext "$file" && root=$REPLY
    read -r stamp < "$file" && registered[$root]=$stamp
  done
  z.process.scope.sample roots=registered exclude=excluded || return 1
  local -a samples=("${REPLY[@]}")
  zgov_members=()
  zgov_stamp=()
  zgov_rss=()
  for row in "${samples[@]}"; do
    read -r root pid cpu rss stamp <<< "$row"
    identity="$root:$pid:$stamp"
    ticks[$identity]=$cpu
    delta=$(( cpu - ${zgov_ticks[$identity]:-0} ))
    if z.is.eq "$pid" "$root"; then
      totals[$root]=${zgov_time[$root]:-0}
    fi
    (( delta > 0 )) && (( totals[$root] += delta ))
    (( zgov_rss[$root] += rss ))
    zgov_stamp[$pid]=$stamp
    zgov_members[$root]+=" $pid"
    # 制限中に生まれた子を記録し、親が先に終了しても解除できるようにする。
    if z.int.is.positive "${zgov_share[$root]:-0}" && z.is.null "$zgov_ticks[$identity]"; then
      z.file.write.last path="$zgov_dir/throttled.$root" content="$pid $stamp" || return 1
    fi
  done
  z.hash.entries ticks
  zgov_ticks=("${REPLY[@]}")
  z.hash.entries totals
  zgov_time=("${REPLY[@]}")
  z.hash.keys registered
  for root in "${REPLY[@]}"; do
    z.is.not.null "$zgov_members[$root]" && continue
    if z.file.exists "$zgov_dir/throttled.$root"; then
      z.governor.adapter.taskpolicy._limit "$root" 0 || return 1
    fi
    rm -f -- "$zgov_dir/shell.$root"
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
      z.process.scope.join pid="$root" && return 0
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

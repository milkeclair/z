# 共有sliceを作成し稼働中の場合は上限を更新する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.systemd._init
#  # 結果: 参加先をgovernor.sliceファイルに記録する
z.governor.adapter.systemd._init() {
  local key amount units
  zgov_cpus=$(nproc) || return 1
  while read -r key amount units; do
    if z.is.eq "$key" MemTotal:; then
      zgov_memory=$(( amount * 1024 ))
      break
    fi
  done < /proc/meminfo
  z.int.is.positive "$zgov_cpus" && z.int.is.positive "$zgov_memory" || return 1
  local cpu=$(( zgov_cpus * Z_GOVERNOR_CPU * 10000 ))
  local memory=$(( zgov_memory * Z_GOVERNOR_MEMORY / 100 ))
  if z.file.exists "$zgov_dir/governor.slice"; then
    read -r zgov_slice zgov_invocation < "$zgov_dir/governor.slice" || return 1
    z.is.not.null "$zgov_invocation" || return 1
    if z.governor.adapter.systemd._locate; then
      zgov_group=$REPLY[1]
      z.governor.adapter.systemd._clear || return 1
      z.process.scope.systemd.limit unit="$zgov_slice" cpu="$cpu" memory="$memory" || return 1
    elif z.int.is.eq $? 2; then
      zgov_invocation=""
    else
      return 1
    fi
  fi
  if z.is.null "$zgov_group"; then
    zgov_slice=zgov$$.slice
    z.process.scope.systemd.limit unit="$zgov_slice" cpu="$cpu" memory="$memory" create=true || return 1
    z.governor.adapter.systemd._locate || return 1
    zgov_group=$REPLY[1]
    zgov_invocation=$REPLY[2]
    z.file.write path="$zgov_dir/governor.slice.tmp" content="$zgov_slice $zgov_invocation"$'\n' || return 1
    mv -f -- "$zgov_dir/governor.slice.tmp" "$zgov_dir/governor.slice" || return 1
  fi
  [[ -r $zgov_group/cpu.max && -r $zgov_group/memory.high ]]
}

# scopeごとの累積CPU時間とメモリを集める
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.systemd._observe
#  # 結果: zgov_timeとzgov_rssを更新する
z.governor.adapter.systemd._observe() {
  local dir id key micros bytes populated
  zgov_time=()
  zgov_rss=()
  z.governor.adapter.systemd._pressure
  for dir in "$zgov_group"/z-shell-<->.scope(N/); do
    z.path.stem "$dir"
    z.str.remove.prefix "$REPLY" "z-shell-" && id=$REPLY
    # 列挙直後にもscopeが消えることがある。
    read -r key populated < "$dir/cgroup.events" || continue
    z.is.eq "$key" populated && z.int.is.positive "$populated" || continue
    read -r key micros < "$dir/cpu.stat" || continue
    read -r bytes < "$dir/memory.current" || continue
    z.is.eq "$key" usage_usec && z.int.is.match "$micros" && z.int.is.match "$bytes" || continue
    zgov_time[$id]=$micros
    zgov_rss[$id]=$bytes
  done 2>/dev/null
}

# 指定したscopeに後続処理用のCPU上限を設定する
#
# $1: 起点PID
# $2: 配分の分母（0で解除）
# $3?: 競合時のCPUWeight（既定100）
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.systemd._limit 123 3
#  # 結果: 123のscopeを全体上限の3分の1に制限する
z.governor.adapter.systemd._limit() {
  local quota=18446744073709551615
  if z.int.is.positive "$2"; then
    quota=$(( zgov_cpus * Z_GOVERNOR_CPU * 10000 / $2 ))
    z.int.is.lt "$quota" 1000 && quota=1000
  fi
  z.process.scope.systemd.limit unit="z-shell-$1.scope" cpu="$quota" weight="${3:-100}"
}

# 既存のscopeの追加制限を解除する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.systemd._clear
#  # 結果: 既存の各scopeで共有上限まで利用できる
z.governor.adapter.systemd._clear() {
  local dir slice failed=0
  for dir in "$zgov_group"/z-shell-<->.scope(N/); do
    slice=$(systemctl --user show "$dir:t" -p Slice --value) || { z.dir.not.exists "$dir" || failed=1; continue; }
    z.is.eq "$slice" "$zgov_slice" || { failed=1; continue; }
    if z.str.start_with "$(<"$dir/cpu.max")" "max " && z.is.eq "$(<"$dir/cpu.weight")" 100; then
      continue
    fi
    z.process.scope.systemd.limit unit="$dir:t" cpu=18446744073709551615 weight=100 || z.dir.not.exists "$dir" || failed=1
  done
  return $failed
}

# プロセスを終了させずに共有制限を解除する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.systemd._release
#  # 結果: 各scopeとsliceの制限を解除する
z.governor.adapter.systemd._release() {
  z.file.exists "$zgov_dir/governor.slice" || return 0
  local zgov_slice zgov_invocation zgov_group
  read -r zgov_slice zgov_invocation < "$zgov_dir/governor.slice" || return 1
  z.is.not.null "$zgov_invocation" || return 1
  if z.governor.adapter.systemd._locate; then
    zgov_group=$REPLY[1]
  else
    z.int.is.eq $? 2
    return
  fi
  z.governor.adapter.systemd._clear || return 1
  z.process.scope.systemd.limit unit="$zgov_slice" cpu=18446744073709551615 memory=18446744073709551615
}

# MemoryHigh到達回数とCPU・メモリの待ち時間が前回から増えたか記録する
#
# REPLY: null
# return: 0
#
# example:
#  z.governor.adapter.systemd._pressure
#  # 結果: highが増加した場合はzgov_stalledを1にする
z.governor.adapter.systemd._pressure() {
  local metric key value avg10 avg60 avg300 total
  zgov_stalled=0
  for metric in memory.events cpu.pressure memory.pressure; do
    [[ -r $zgov_group/$metric ]] || continue
    value=""
    if z.is.eq "$metric" memory.events; then
      while read -r key total; do
        z.is.eq "$key" high || continue
        value=$total
        break
      done < "$zgov_group/$metric"
    else
      read -r key avg10 avg60 avg300 total < "$zgov_group/$metric" || continue
      z.is.eq "$key" some || continue
      z.str.remove.prefix "$total" total=
      value=$REPLY
    fi
    z.int.is.match "$value" || continue
    if z.int.is.gt "$value" "${zgov_counters[$metric]:-$value}"; then
      zgov_stalled=1
    fi
    zgov_counters[$metric]=$value
  done
  return 0
}

# 稼働中のslice配下のscopeに参加する
#
# $1: 実行ディレクトリ
# REPLY: 起点PID
# return: 0|1
#
# example:
#  z.governor.adapter.systemd._join /tmp/run
#  # 参加時のREPLYの例: 123
z.governor.adapter.systemd._join() {
  local slice invocation
  read -r slice invocation < "$1/governor.slice" || return 1
  z.str.is.match "$slice" '^zgov[0-9]+\.slice$' || return 1
  z.str.is.match "$invocation" '^[a-fA-F0-9]{32}$' || return 1
  z.process.scope.systemd.enter "$slice"
}

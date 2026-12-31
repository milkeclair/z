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
  z.file.read path="$zgov_dir/governor.slice" || return 1
  zgov_slice=$REPLY
  if z.governor.adapter.systemd._locate; then
    zgov_group=$REPLY
    z.process.scope.systemd.limit unit="$zgov_slice" cpu="$cpu" memory="$memory" || return 1
    z.governor.adapter.systemd._clear || return 1
  else
    zgov_slice=zgov$$.slice
    z.process.scope.systemd.limit unit="$zgov_slice" cpu="$cpu" memory="$memory" create=true || return 1
    z.file.write path="$zgov_dir/governor.slice" content="$zgov_slice" || return 1
    z.governor.adapter.systemd._locate || return 1
    zgov_group=$REPLY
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
  local dir id key micros bytes
  for dir in "$zgov_group"/z-shell-<->.scope(N/); do
    z.path.stem "$dir"
    z.str.remove.prefix "$REPLY" "z-shell-" && id=$REPLY
    # 列挙直後にもscopeが消えることがある。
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
  local dir failed=0
  for dir in "$zgov_group"/z-shell-<->.scope(N/); do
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
  z.file.read path="$zgov_dir/governor.slice" || return 1
  local zgov_slice=$REPLY
  z.governor.adapter.systemd._locate || return 1
  local zgov_group=$REPLY
  z.governor.adapter.systemd._clear || return 1
  z.process.scope.systemd.limit unit="$zgov_slice" cpu=18446744073709551615 memory=18446744073709551615
}

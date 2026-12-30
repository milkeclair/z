# 実行中のunitにCPU上限と必要な場合はメモリの抑制値を反映する
#
# $1: unit名
# $2: 1秒あたりのCPU時間（マイクロ秒）
# $3?: MemoryHigh（バイト）
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.systemd._set zgov123.slice 2000000
#  # 結果: 2 CPU相当に制限する
z.governor.adapter.systemd._set() {
  local -a props=(CPUQuotaPerSecUSec t "$2")
  if [[ -n $3 ]]; then props+=(MemoryHigh t "$3"); fi
  z.process.scope.systemd._call SetUnitProperties 'sba(sv)' "$1" true $(( $#props / 3 )) "${props[@]}"
}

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
    if [[ $key == MemTotal: ]]; then
      zgov_memory=$(( amount * 1024 ))
      break
    fi
  done < /proc/meminfo
  (( zgov_cpus && zgov_memory )) || return 1
  local cpu=$(( zgov_cpus * Z_GOVERNOR_CPU * 10000 ))
  local memory=$(( zgov_memory * Z_GOVERNOR_MEMORY / 100 ))
  if [[ -f $zgov_dir/governor.slice ]]; then
    zgov_slice=$(<"$zgov_dir/governor.slice")
  fi
  if z.governor.adapter.systemd._locate; then
    zgov_group=$REPLY
    z.governor.adapter.systemd._set "$zgov_slice" "$cpu" "$memory" || return 1
    z.governor.adapter.systemd._clear || return 1
  else
    zgov_slice=zgov$$.slice
    z.process.scope.systemd._call StartTransientUnit 'ssa(sv)a(sa(sv))' "$zgov_slice" fail 2 CPUQuotaPerSecUSec t "$cpu" MemoryHigh t "$memory" 0 || return 1
    print -r -- "$zgov_slice" >| "$zgov_dir/governor.slice" || return 1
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
    id=${dir:t:r}
    id=${id#z-shell-}
    # 列挙直後にもscopeが消えることがある。
    read -r key micros < "$dir/cpu.stat" || continue
    read -r bytes < "$dir/memory.current" || continue
    [[ $key == usage_usec && $micros == <-> && $bytes == <-> ]] || continue
    zgov_time[$id]=$micros
    zgov_rss[$id]=$bytes
  done 2>/dev/null
}

# 指定したscopeに後続処理用のCPU上限を設定する
#
# $1: 起点PID
# $2: 配分の分母（0で解除）
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.systemd._limit 123 3
#  # 結果: 123のscopeを全体上限の3分の1に制限する
z.governor.adapter.systemd._limit() {
  local quota=18446744073709551615
  if (( $2 )); then
    quota=$(( zgov_cpus * Z_GOVERNOR_CPU * 10000 / $2 ))
    (( quota < 1000 )) && quota=1000
  fi
  z.governor.adapter.systemd._set "z-shell-$1.scope" "$quota"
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
    [[ $(<"$dir/cpu.max") == 'max '* ]] && continue
    z.governor.adapter.systemd._set "$dir:t" 18446744073709551615 || [[ ! -d $dir ]] || failed=1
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
  [[ -f $zgov_dir/governor.slice ]] || return 0
  local zgov_slice=$(<"$zgov_dir/governor.slice")
  z.governor.adapter.systemd._locate || return 1
  local zgov_group=$REPLY
  z.governor.adapter.systemd._clear || return 1
  z.governor.adapter.systemd._set "$zgov_slice" 18446744073709551615 18446744073709551615
}

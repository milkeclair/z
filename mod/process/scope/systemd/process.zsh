# ユーザーのsystemdへscope操作を要求する
#
# $1: メソッド名
# $@?: シグネチャと引数
# REPLY: null
# return: 0|1
#
# example:
#  z.process.scope.systemd._call ListUnits
#  # systemdに接続できた場合のreturn: 0
z.process.scope.systemd._call() {
  command busctl --user --timeout=2s call org.freedesktop.systemd1 /org/freedesktop/systemd1 org.freedesktop.systemd1.Manager "$@" >/dev/null
}

# 移動先が現在のプロセスに反映されるまで待つ
#
# $1: scope名
# REPLY: null
# return: 0|1
#
# example:
#  z.process.scope.systemd._await z-shell-123.scope
#  # 参加済みの場合のreturn: 0
z.process.scope.systemd._await() {
  local group
  repeat 100; do
    IFS= read -r group < /proc/self/cgroup || return 1
    z.str.start_with "$group" "0::" && z.str.end_with "$group" "/$1" && return 0
    sleep 0.01
  done
  return 1
}

# 現在のプロセスを指定sliceの新規scopeへ移す
#
# $1: slice名
# REPLY: null
# return: 0|1
#
# example:
#  z.process.scope.systemd._create app.slice
#  # 結果: 現在のプロセスをapp.sliceに配置する
z.process.scope.systemd._create() {
  z.int.is.eq $# 1 && z.str.is.match "$1" '^[a-zA-Z0-9][a-zA-Z0-9_.-]*\.slice$' || return 1
  zmodload zsh/system || return 1
  local pid=$sysparams[pid] slice=$1
  local unit="z-shell-$pid.scope"
  z.process.scope.systemd._call StartTransientUnit 'ssa(sv)a(sa(sv))' "$unit" fail 3 Delegate b true PIDs au 1 "$pid" Slice s "$slice" 0 || return 1
  z.process.scope.systemd._await "$unit" || return 1
}

# 現在のシェルが指定slice配下なら起点を引き継ぎ、未参加なら新規に配置する
#
# $1: slice名
# REPLY: 起点のPID
# return: 0|1
#
# example:
#  z.process.scope.systemd.enter example.slice
#  # 既にz-shell-123.scopeに所属している場合のREPLY: 123
z.process.scope.systemd.enter() {
  local slice=$1 group
  IFS= read -r group < /proc/self/cgroup || return 1
  if [[ $group == */"$slice"/z-shell-<1->.scope ]]; then
    z.str.remove.prefix "$group" "0::"
    z.path.stem "$REPLY"
    z.str.remove.prefix "$REPLY" "z-shell-"
    return 0
  fi

  z.process.scope.systemd._create "$slice" || return 1
  REPLY=$sysparams[pid]
}

# ユーザーのscopeまたはsliceの資源上限を設定する
#
# $unit: 対象のscopeまたはslice
# $cpu: 1秒あたりのCPU時間（マイクロ秒）
# $memory?: MemoryHigh（バイト）
# $weight?: 競合時のCPUWeight（1〜10000）
# $create?: 新しいsliceを作成する場合はtrue
# REPLY: null
# return: 0|1
#
# example:
#  z.process.scope.systemd.limit unit=example.slice cpu=2000000
#  # 結果: 既存のexample.sliceを2 CPU相当に制限する
z.process.scope.systemd.limit() {
  z.arg.named unit "$@" && local unit=$REPLY
  z.arg.named cpu "$@" && local cpu=$REPLY
  z.arg.named weight "$@" && local weight=$REPLY
  z.arg.named memory "$@" && local memory=$REPLY
  z.arg.named create "$@" default=false && local create=$REPLY
  z.str.is.match "$unit" '^[a-zA-Z0-9][a-zA-Z0-9_.-]*\.(slice|scope)$' || return 1
  z.str.is.match "$cpu" '^[0-9]+$' || return 1
  local -a props=(CPUQuotaPerSecUSec t "$cpu")
  if z.is.not.null "$weight"; then
    z.int.is.between "$weight" min=1 max=10000 signed=false || return 1
    props+=(CPUWeight t "$weight")
  fi
  if z.is.not.null "$memory"; then
    z.str.is.match "$memory" '^[0-9]+$' || return 1
    props+=(MemoryHigh t "$memory")
  fi
  if z.is.true "$create" && z.str.end_with "$unit" ".slice"; then
    z.process.scope.systemd._call StartTransientUnit 'ssa(sv)a(sa(sv))' "$unit" fail $(( $#props / 3 )) "${props[@]}" 0
  elif z.is.false "$create"; then
    z.process.scope.systemd._call SetUnitProperties 'sba(sv)' "$unit" true $(( $#props / 3 )) "${props[@]}"
  else
    return 1
  fi
}

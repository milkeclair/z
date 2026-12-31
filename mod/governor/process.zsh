typeset -g z_governor_home=${${(%):-%N}:A:h}

# 対象のZsh起動ファイルに参加と任命の設定を追加する
#
# $cpu_per: 全CPUに対する割合（1～100）
# $memory_per: メモリ容量に対する割合（1～100）
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.init cpu_per=50 memory_per=40
#  # 結果: .zshenvに参加、.zshrcに任命の設定が入る
z.governor.init() {
  z.governor.config._parse "$@" || return 1
  local cpu=$REPLY[1] memory=$REPLY[2] dir=${ZDOTDIR:-$HOME}
  local file=$z_root/mod/governor/process.zsh
  [[ -f $file && -d $dir ]] || return 1
  local join="if [[ -r ${(q)file} ]]; then source ${(q)file} && z.governor.join; fi"
  local appoint="if (( \$+functions[z.governor.appoint] )); then z.governor.appoint cpu_per=$cpu memory_per=$memory; fi"
  z.governor.init._write "$dir/.zshenv" "$join" || return 1
  z.governor.init._write "$dir/.zshrc" "$appoint"
}

# 未任命なら負荷制御を開始し、現在のシェルを参加させる
#
# $cpu_per: 全CPUに対する割合（1～100）
# $memory_per: メモリ容量に対する割合（1～100）
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.appoint cpu_per=50 memory_per=40
#  # 結果: 既存の任期を維持し、未参加なら参加する
z.governor.appoint() {
  z.governor.config._parse "$@" || return 1
  local -x Z_GOVERNOR_CPU=$REPLY[1] Z_GOVERNOR_MEMORY=$REPLY[2]
  if ! z.daemon.is.running name=governor; then
    z.daemon.start name=governor command=z.governor._serve || return 1
  fi
  z.governor.join
}

# 任命中のgovernorへ現在のシェルを参加させる
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.join
#  # 未任命または参加済みの場合のreturn: 0
z.governor.join() {
  emulate -L zsh
  local dir=${Z_DAEMON_DIR:-${XDG_RUNTIME_DIR:-/tmp}/z-daemon-$EUID}
  [[ -z $Z_GOVERNOR_EXEMPT && -O $dir && ! -L $dir && -f $dir/governor@default.ready ]] || return 0
  local server slice root row
  IFS= read -r server < "$dir/governor@default.ready" || return 0
  [[ $server == <1-> ]] && kill -0 "$server" 2>/dev/null || return 0
  zmodload zsh/system || return 1
  local guard
  if zsystem flock -t 0 -f guard "$dir/governor@default.lock" 2>/dev/null; then
    zsystem flock -u "$guard"
    return 0
  fi
  case $OSTYPE in
    linux*)
      IFS= read -r slice < "$dir/governor.slice" || return 1
      [[ $slice == zgov<->.slice ]] || return 1
      IFS= read -r row < /proc/self/cgroup || return 1
      if [[ $row == */$slice/z-shell-<->.scope ]]; then
        root=${row##*z-shell-}
        root=${root%.scope}
      else
        source "$z_governor_home/../process/scope/systemd/process.zsh" || return 1
        z.process.scope.systemd.create "$slice" || return 1
        root=$sysparams[pid]
      fi
      ;;
    darwin*)
      if [[ $Z_PROCESS_SCOPE_PID == <1-> && -f $dir/shell.$Z_PROCESS_SCOPE_PID ]]; then
        return 0
      fi
      root=$sysparams[pid]
      local stamp
      stamp=$(LC_ALL=C ps -p "$root" -o lstart=) || return 1
      print -r -- "$stamp" >| "$dir/shell.$root" || return 1
      ;;
    *) return 1 ;;
  esac
  typeset -gx Z_PROCESS_SCOPE_PID=$root
  [[ $root == $sysparams[pid] ]] || return 0
  typeset -ga chpwd_functions
  (( ${chpwd_functions[(Ie)z.governor._moved]} )) || chpwd_functions+=(z.governor._moved)
  z.governor._moved
}

# 表示用に起点シェルの現在のディレクトリを記録する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor._moved
#  # 結果: 参加中なら表示用のパスを更新する
z.governor._moved() {
  local dir=${Z_DAEMON_DIR:-${XDG_RUNTIME_DIR:-/tmp}/z-daemon-$EUID}
  if [[ $Z_PROCESS_SCOPE_PID == $sysparams[pid] && -f $dir/governor@default.ready && -O $dir && ! -L $dir ]]; then
    print -r -- "$PWD" >| "$dir/cwd.$Z_PROCESS_SCOPE_PID"
  fi
  return 0
}

# 任期中に各シェルの負荷を観測して制御する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor._serve
#  # 結果: 解任まで1秒間隔で制御する
z.governor._serve() {
  zmodload zsh/datetime || return 1
  local LC_ALL=C
  local zgov_dir=$z_daemon_dir zgov_slice zgov_group zgov_cpus zgov_memory
  local zgov_last=$EPOCHREALTIME zgov_turn=0
  local -A zgov_time zgov_rss zgov_hot zgov_cold zgov_share zgov_pct
  local -A zgov_members zgov_stamp
  local -i zgov_pressure=0
  local -a zgov_queue=()
  local measurement_pid
  z.governor.config._parse cpu_per=$Z_GOVERNOR_CPU memory_per=$Z_GOVERNOR_MEMORY || return 1
  trap 'rm -f -- "$zgov_dir/governor@default.ready" "$zgov_dir/bench.ready"; z.governor.adapter._release' EXIT
  z.governor.adapter._init || return 1
  z.governor.observe._publish || return 1
  z.daemon.ready || return 1
  while true; do
    z.daemon.maintain || :
    z.governor.observe._tick || return 1
    if z.daemon.identify "$zgov_dir/bench"; then
      measurement_pid=$REPLY
      z.governor.regulate._apply 1
      print -r -- "$measurement_pid" >| "$zgov_dir/bench.ready"
    else
      z.governor.regulate._apply 0
    fi
    z.governor.observe._publish || return 1
    sleep 1
  done
}

# 任期を終了し稼働中のシェルの制限を解除する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.dismiss
#  # 結果: 稼働中の処理を残して制限を解除する
z.governor.dismiss() {
  z.daemon.prepare || return 1
  local zgov_dir=$REPLY lock
  zmodload zsh/system || return 1
  # 後処理中に別シェルが新しい任期の制限を設定しないよう起動予約を保持する。
  : >> "$zgov_dir/governor@default.start" || return 1
  zsystem flock -t 10 -f lock "$zgov_dir/governor@default.start" || return 1
  {
    if z.daemon.identify "$zgov_dir/governor@default"; then
      z.daemon.stop name=governor || return 1
    fi
    z.governor.adapter._release
  } always {
    zsystem flock -u $lock
  }
}

# 測定対象のコマンドや関数を制御対象の外で実行する
#
# $@: コマンドまたは関数と引数
# REPLY: null
# return: 測定対象の終了コード。準備失敗時は1
#
# example:
#  z.governor.bench z.version
#  # 正常終了した場合のreturn: 0
z.governor.bench() {
  (( $# )) || return 1
  if [[ -n $Z_GOVERNOR_EXEMPT ]] || ! z.daemon.is.running name=governor; then
    ( "$@" )
    return $?
  fi
  z.daemon.prepare || return 1
  local dir=$REPLY
  (
    zmodload zsh/system || exit 1
    z.governor.bench._wait "$dir" || exit 1
    local ticket=$REPLY
    trap 'rm -f -- "$ticket"' EXIT
    local lock pid=$sysparams[pid] acknowledged=false
    : >> "$dir/bench.lock" || exit 1
    zsystem flock -f lock "$dir/bench.lock" || exit 1
    export Z_GOVERNOR_EXEMPT=1
    if [[ $OSTYPE == darwin* ]]; then
      taskpolicy -B -p "$pid" || exit 1
    fi
    z.process.scope.create || exit 1
    z.process.started pid=$pid || exit 1
    rm -f -- "$dir/bench.ready"
    print -r -- "$pid $REPLY" >| "$dir/bench.pid" || exit 1
    {
      repeat 100; do
        if [[ -f $dir/bench.ready && $(<"$dir/bench.ready") == $pid ]]; then
          acknowledged=true
          break
        fi
        sleep 0.05
      done
      [[ $acknowledged == true ]] || exit 1
      "$@"
      local result=$?
    } always {
      rm -f -- "$dir/bench.pid" "$dir/bench.ready"
    }
    exit $result
  )
}

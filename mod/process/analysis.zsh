# 一覧表示とPID解決で共通の検索条件を取得する
#
# $pid?: プロセスID
# $port?: 待受ポート
# $name?: プロセス名
# REPLY: 条件名と値
# return: 0|1
#
# example:
#  z.process._selector port=0080
#  # REPLY: (port 80)
z.process._selector() {
  if ! z.int.is.eq $# 1; then
    z.io.error "Specify exactly one of pid=, port=, or name="
    return 1
  fi

  case $1 in
  pid=*)
    z.arg.named pid "$@" && local pid=$REPLY
    if ! z.process.is._pid "$pid"; then
      z.io.error "Invalid process ID: $pid"
      return 1
    fi
    REPLY=(pid $(( 10#$pid )))
    ;;
  port=*)
    z.arg.named port "$@" && local port=$REPLY
    if ! z.int.is.lteq ${#port} 5 || ! z.int.is.between "$port" min=1 max=65535 signed=false; then
      z.io.error "Invalid TCP port: $port"
      return 1
    fi
    REPLY=(port $(( 10#$port )))
    ;;
  name=*)
    z.arg.named name "$@" && local name=$REPLY
    if z.is.null "$name"; then
      z.io.error "Process name is required"
      return 1
    fi
    REPLY=(name "$name")
    ;;
  *)
    z.io.error "Invalid process selector: $1"
    return 1
    ;;
  esac
}

# 1つのプロセス指定から、重複のない正のPIDを解決する
#
# $pid?: プロセスID（1..2147483647）
# $port?: TCP待受ポート（1..65535、lsofが必要）
# $name?: ps commと完全一致で照合するプロセス名（psが必要）
# REPLY: 成功時に一致したPID
# return: 解決できた場合は0、それ以外は1
#
# example:
#  z.process._pids pid=12345
#  # REPLY: ("12345")
#  # return: 0
z.process._pids() {
  z.process._selector "$@" || return 1
  local selector=$REPLY[1] value=$REPLY[2]

  case $selector in
  pid)
    REPLY=("$value")
    return 0
    ;;
  port)
    local port=$value
    # localの終了コードで上書きされる前に、コマンド置換の成否を保存する。
    local listing="$(lsof -nP -t -iTCP:$port -sTCP:LISTEN)" lookup_status=$?
    if z.int.is.not.zero "$lookup_status"; then
      z.io.error "Unable to resolve TCP listeners for port: $port"
      return 1
    fi
    z.str.split.line "$listing" empty=drop
    local pids=("${REPLY[@]}")
    ;;
  name)
    local name=$value
    local listing="$(ps -A -o pid= -o comm=)" lookup_status=$?
    if z.int.is.not.zero "$lookup_status"; then
      z.io.error "Unable to list processes"
      return 1
    fi

    local pids=()
    local process_pid process_name
    while IFS=$' \t' read -r process_pid process_name; do
      z.is.eq "$process_name" "$name" && pids+=("$process_pid")
    done <<< "$listing"
    ;;
  esac

  if z.int.is.zero ${#pids}; then
    z.io.error "No matching process: $1"
    return 1
  fi

  local target_pid
  for target_pid in "${pids[@]}"; do
    if ! z.process.is._pid "$target_pid"; then
      z.io.error "Invalid process ID: $target_pid"
      return 1
    fi
  done

  z.arr.unique "${pids[@]}"
}

# プロセスID・名前・取得可能なTCP待受ポートを表示する
# 絞り込みの指定は最大1つ。指定がなければ全プロセスを一覧する
#
# $pid?: 正のプロセスID
# $port?: プロセスの選択に使うTCP待受ポート
# $name?: ps commと完全一致で照合するプロセス名
# REPLY: ヘッダーを除いたタブ区切りの行
# return: 成功時は0、それ以外は1
#
# example:
#  # PID12345のnodeがTCP3000を待ち受けている場合
#  z.process.list pid=12345
#  # 出力:
#  # PID<TAB>NAME<TAB>PORTS
#  # 12345<TAB>node<TAB>3000
#  # REPLY: $'12345\tnode\t3000'
#  # return: 0
z.process.list() {
  local filter_pid="" filter_name="" filter_port=""
  local -a selection=(-A)
  if z.arg.is.present "$@"; then
    z.process._selector "$@" || { REPLY=""; return 1; }
    case $REPLY[1] in
    pid)
      filter_pid=$REPLY[2]
      selection=(-p "$filter_pid")
      ;;
    name) filter_name=$REPLY[2] ;;
    port) filter_port=$REPLY[2] ;;
    esac
  fi

  local listing
  if ! listing=$(ps "${selection[@]}" -o pid= -o comm=); then
    z.io.error "Unable to list processes"
    REPLY=""
    return 1
  fi
  z.process.list._ports "${filter_pid:+pid=$filter_pid}" || return 1
  local -A ports=("${(@)REPLY}")
  local pid name
  local -a rows=()
  while IFS=$'\t ' read -r pid name; do
    z.int.is.match "$pid" || continue
    z.is.null "$filter_pid" || z.is.eq "$pid" "$filter_pid" || continue
    z.is.null "$filter_name" || z.is.eq "$name" "$filter_name" || continue
    z.is.null "$filter_port" || z.str.includes ",${ports[$pid]}," ",$filter_port," || continue
    rows+=("$pid"$'\t'"$name"$'\t'"${ports[$pid]:--}")
  done <<< "$listing"

  if z.arg.is.present "$@" && z.arg.is.empty "${rows[@]}"; then
    z.io.error "No matching process: $1"
    REPLY=""
    return 1
  fi

  z.arr.join.line "${rows[@]}"
  local result=$REPLY
  z.io message=$'PID\tNAME\tPORTS'
  z.is.not.null "$result" && z.io message="$result"
  REPLY="$result"
}

# PIDを検証しプロセス属性を読み取る
#
# $1: 属性
# $pid: 正のプロセスID
# REPLY: 属性値
# return: 0|1
#
# example:
#  z.process._field name pid=123
#  # REPLYの例: zsh
z.process._field() {
  local field=$1
  shift
  z.str.start_with "$1" "pid=" || return 1
  z.process._pids "$@" || return 1
  local pid=$REPLY[1]
  REPLY=""
  case $OSTYPE in
    linux*) z.process.adapter._linux "$pid" "$field" ;;
    *) z.process.adapter._ps "$pid" "$field" ;;
  esac
}

# プロセス名を取得する
#
# $pid: 正のプロセスID
# REPLY: プロセス名
# return: 0|1
#
# example:
#  z.process.name pid=123
#  # REPLYの例: zsh
z.process.name() {
  z.process._field name "$@"
}

# コマンド（Linuxは引数配列、その他は表示文字列）を取得する
#
# $pid: 正のプロセスID
# REPLY: コマンド（Linuxは引数配列、その他は表示文字列）
# return: 0|1
#
# example:
#  z.process.command pid=123
#  # REPLYの例: ("sleep" "30")
z.process.command() {
  z.process._field command "$@"
}

# 親PIDを取得する
#
# $pid: 正のプロセスID
# REPLY: 親PID
# return: 0|1
#
# example:
#  z.process.ppid pid=123
#  # REPLYの例: 1
z.process.ppid() {
  z.process._field ppid "$@"
}

# プロセスグループIDを取得する
#
# $pid: 正のプロセスID
# REPLY: プロセスグループID
# return: 0|1
#
# example:
#  z.process.pgid pid=123
#  # REPLYの例: 123
z.process.pgid() {
  z.process._field pgid "$@"
}

# 起動時刻（Linuxは起動後のtick数、その他はlstart）を取得する
#
# $pid: 正のプロセスID
# REPLY: 起動時刻（Linuxは起動後のtick数、その他はlstart）
# return: 0|1
#
# example:
#  z.process.started pid=123
#  # REPLYの例: 53717
z.process.started() {
  z.process._field started "$@"
}

# プロセスの状態を取得する
#
# $pid: 正のプロセスID
# REPLY: プロセスの状態
# return: 0|1
#
# example:
#  z.process.state pid=123
#  # REPLYの例: S
z.process.state() {
  z.process._field state "$@"
}

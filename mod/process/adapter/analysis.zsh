# Linuxのプロセス属性を読み取る
#
# $1: PID
# $2: 属性
# REPLY: 指定した属性
# return: 0|1
#
# example:
#  z.process.adapter._linux 123 ppid
#  # REPLYの例: 1
z.process.adapter._linux() {
  local pid=$1 field=$2 base=/proc/$1 line
  case $field in
    name) REPLY="$(<$base/comm)" 2>/dev/null; return $? ;;
    command)
      local -a args
      local arg
      while IFS= read -r -d '' arg; do args+=("$arg"); done < "$base/cmdline" || return 1
      REPLY=("${args[@]}")
      return 0
      ;;
  esac
  line="$(<$base/stat)" || return 1
  # comm は空白や右括弧を含められる。
  local -a cols=(${=${line##*\) }})
  z.int.is.gteq ${#cols} 22 || return 1
  case $field in
    state) REPLY=$cols[1] ;;
    ppid) REPLY=$cols[2] ;;
    pgid) REPLY=$cols[3] ;;
    started) REPLY=$cols[20] ;;
    cpu)
      local hz=$(getconf CLK_TCK)
      z.int.is.positive "$hz" || return 1
      REPLY=$(( (cols[12] + cols[13]) * 1000000 / hz ))
      ;;
    rss)
      local bytes=$(getconf PAGESIZE)
      z.int.is.positive "$bytes" || return 1
      REPLY=$(( cols[22] * bytes ))
      ;;
    *) return 1 ;;
  esac
}

# psからプロセス属性を読み取る
#
# $1: PID
# $2: 属性
# REPLY: 指定した属性
# return: 0|1
#
# example:
#  z.process.adapter._ps 123 ppid
#  # REPLYの例: 1
z.process.adapter._ps() {
  local column value
  case $2 in
    name) column=comm ;;
    command) column=command ;;
    state) column=state ;;
    started) column=lstart ;;
    cpu) column=time ;;
    rss|ppid|pgid) column=$2 ;;
    *) return 1 ;;
  esac
  value=$(LC_ALL=C ps -ww -p "$1" -o "$column=") || return 1
  z.str.trim "$value"
  case $2 in
    rss) REPLY=$(( REPLY * 1024 )) ;;
    cpu) z.process.adapter._micros "$REPLY" ;;
    state) REPLY=$REPLY[1] ;;
  esac
}

# psの累積CPU時間をマイクロ秒へ変換する
#
# $1: time列の値
# REPLY: 累積CPU時間（マイクロ秒）
# return: 0|1
#
# example:
#  z.process.adapter._micros 1:02.50
#  # REPLY: 62500000
z.process.adapter._micros() {
  local LC_ALL=C part
  local -F seconds=0
  z.str.split str="$1" delimiter=:
  for part in "${REPLY[@]}"; do
    [[ $part == <-> || $part == <->.<-> ]] || return 1
    seconds=$(( seconds * 60 + part ))
  done
  printf -v REPLY "%.0f" $(( seconds * 1000000 ))
}

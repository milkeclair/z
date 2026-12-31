# TCPポートが空いているか確認する
#
# $1: ポート番号
# REPLY: null
# return: ポートが空いている場合は0、それ以外は1
#
# example:
#  # TCP41080が空いており、待受可能な場合
#  z.wtproxy.port.is._free 41080
#  # return: 0
z.wtproxy.port.is._free() {
  local port=$1

  z.io.null z.socket.tcp.listen port="$port" || return 1
  z.io.null z.socket.close fd="$REPLY"
}

# ポートが使用済みポートに含まれるか確認する
#
# $1: ポート番号
# $@?: 使用済みポート
# REPLY: null
# return: ポートが使用中の場合は0、それ以外は1
#
# example:
#  z.wtproxy.port.is._used 41080 41080 41081
#  # return: 0
#  z.wtproxy.port.is._used 41082 41080 41081
#  # return: 1
z.wtproxy.port.is._used() {
  local port=$1
  shift
  z.arr.includes target="$port" "$@"
}

# 標準入出力を除くFDとして指定できるか調べる
#
# $1: FD
# REPLY: null
# return: 0|1
#
# example:
#  z.socket.is._fd 2
#  # return: 1
z.socket.is._fd() {
  local REPLY
  z.int.is.lteq ${#1} 10 && z.int.is.between "$1" min=3 max=2147483647 signed=false
}

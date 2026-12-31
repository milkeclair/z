# 正のプロセスIDとして指定できるか判定する
#
# $1: PID
# REPLY: null
# return: 0|1
#
# example:
#  z.process.is._pid 0
#  # return: 1
z.process.is._pid() {
  z.int.is.lteq ${#1} 10 && z.int.is.between "$1" min=1 max=2147483647 signed=false
}

# 終了済みのゾンビを除きプロセスが存在するかを調べる
#
# $pid: 正のプロセスID
# REPLY: null
# return: 0|1
#
# example:
#  z.process.is.running pid=$$
#  # return: 0
z.process.is.running() {
  z.process.state "$@" 2>/dev/null || return 1
  local state=$REPLY
  z.is.not.null "$state" && z.arr.excludes target="$state" Z X
}

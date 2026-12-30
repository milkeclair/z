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
  z.process.state "$@" 2>/dev/null && [[ -n $REPLY && $REPLY != [ZX] ]]
}

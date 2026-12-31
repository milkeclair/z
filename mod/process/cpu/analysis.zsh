# 累積CPU時間（マイクロ秒）を取得する
#
# $pid: 正のプロセスID
# REPLY: 累積CPU時間（マイクロ秒）
# return: 0|1
#
# example:
#  z.process.cpu.time pid=123
#  # REPLYの例: 150000
z.process.cpu.time() {
  z.process._field cpu "$@"
}

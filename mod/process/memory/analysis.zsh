# 常駐メモリ（バイト）を取得する
#
# $pid: 正のプロセスID
# REPLY: 常駐メモリ（バイト）
# return: 0|1
#
# example:
#  z.process.memory.rss pid=123
#  # REPLYの例: 4096000
z.process.memory.rss() {
  z.process._field rss "$@"
}

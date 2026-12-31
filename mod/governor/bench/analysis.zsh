# 測定待ち、または測定中のプロセスを開始時刻と照合する
#
# $1: 実行ディレクトリ
# REPLY: PID
# return: 0|1
#
# example:
#  z.governor.bench._pid /tmp/run
#  # 測定中のREPLYの例: 123
z.governor.bench._pid() {
  local file=$1/bench.pid pid started
  z.file.exists "$file" || return 1
  read -r pid started < "$file" || return 1
  z.process.started pid="$pid" 2>/dev/null || return 1
  z.is.eq "$REPLY" "$started" || return 1
  REPLY=$pid
}

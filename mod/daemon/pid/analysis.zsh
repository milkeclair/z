# 管理プロセスと稼働しているインスタンスのPIDを列挙する
#
# REPLY: PIDの配列
# return: 0|1
#
# example:
#  z.daemon.pid.list
#  # 管理プロセスとデーモンが1つずつある場合のREPLYの例: (123 124)
z.daemon.pid.list() {
  z.daemon.prepare || return 1
  local dir=$REPLY file
  local -a pids=()
  for file in "$dir/broker.pid" "$dir"/*@*.pid(N); do
    z.daemon._identify "${file:r}" && pids+=("$REPLY")
  done
  REPLY=("${pids[@]}")
}

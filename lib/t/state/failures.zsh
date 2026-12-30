z_t_states[failures]=0

# 失敗したテスト数を取得する
#
# REPLY: 失敗したテスト数
# return: null
#
# example:
#  z_t_states[failures]=2
#  z.t.state._failures
#  # REPLY: 2
z.t.state._failures() {
  REPLY=${z_t_states[failures]}
}

# 失敗したテスト数を1増やす
#
# REPLY: null
# return: null
#
# example:
#  # failures=0の場合
#  z.t.state.failures._increment
#  z.t.state._failures
#  # REPLY: 1
z.t.state.failures._increment() {
  (( z_t_states[failures]++ ))
}

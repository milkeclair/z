z_t_states[current_it_failures]=0

# 現在のitの失敗件数を取得する
#
# REPLY: 現在のitの失敗件数
# return: null
#
# example:
#  z_t_states[current_it_failures]=0
#  z.t.state._current_it_failures
#  # REPLY: 0
z.t.state._current_it_failures() {
  REPLY=$z_t_states[current_it_failures]
}

# 現在のitの失敗件数を増やす
#
# REPLY: null
# return: null
#
# example:
#  # current_it_failures=0の場合
#  z.t.state.current_it_failures._increment
#  z.t.state._current_it_failures
#  # REPLY: 1
z.t.state.current_it_failures._increment() {
  (( z_t_states[current_it_failures]++ ))
}

# 現在のitの失敗件数をリセットする
#
# REPLY: null
# return: null
#
# example:
#  z.t.state.current_it_failures._reset
#  z.t.state._current_it_failures
#  # REPLY: 0
z.t.state.current_it_failures._reset() {
  z_t_states[current_it_failures]=0
}

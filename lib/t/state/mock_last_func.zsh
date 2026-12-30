z_t_states[mock_last_func]=""

# 最後にモックした関数名を取得する
#
# REPLY: 関数名
# return: null
#
# example:
#  z.t.state.mock_last_func._set my_func
#  z.t.state._mock_last_func
#  # REPLY: "my_func"
z.t.state._mock_last_func() {
  REPLY=$z_t_states[mock_last_func]
}

# 最後にモックした関数名を設定する
#
# $1: 関数名
# REPLY: null
# return: null
#
# example:
#  z.t.state.mock_last_func._set my_mocked_function
#  z.t.state._mock_last_func
#  # REPLY: "my_mocked_function"
z.t.state.mock_last_func._set() {
  z_t_states[mock_last_func]=$1
}

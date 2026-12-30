z_t_states[all_log]="${Z_TEST_ALL_LOG:-false}"

# all_logの状態を取得する
#
# REPLY: true|false
# return: null
#
# example:
#  z.t.state.all_log._set true
#  z.t.state._all_log
#  # REPLY: "true"
z.t.state._all_log() {
  REPLY=${z_t_states[all_log]}
}

# all_logの状態を設定する
#
# $1: true|false
# REPLY: null
# return: null
#
# example:
#  z.t.state.all_log._set true
#  z.t.state._all_log
#  # REPLY: "true"
z.t.state.all_log._set() {
  z_t_states[all_log]=$1
}

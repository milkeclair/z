z_t_states[compact]="${Z_TEST_COMPACT:-false}"

# compactの状態を取得する
#
# REPLY: true|false
# return: null
#
# example:
#  z.t.state.compact._set false
#  z.t.state._compact
#  # REPLY: "false"
z.t.state._compact() {
  REPLY=${z_t_states[compact]}
}

# compactの状態を設定する
#
# $1: true|false
# REPLY: null
# return: null
#
# example:
#  z.t.state.compact._set true
#  z.t.state._compact
#  # REPLY: "true"
z.t.state.compact._set() {
  z_t_states[compact]=$1
}

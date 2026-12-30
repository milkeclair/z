z_t_states[skip_describe]="false"
z_t_states[skip_context]="false"
z_t_states[skip_it]="false"

# describe階層のスキップ状態を取得する
#
# REPLY: true|false
# return: null
#
# example:
#  z.t.state.skip.describe._set false
#  z.t.state.skip._describe
#  # REPLY: "false"
z.t.state.skip._describe() {
  REPLY=${z_t_states[skip_describe]}
}

# describe階層のスキップ状態を設定する
#
# $1: true|false
# REPLY: null
# return: null
#
# example:
#  z.t.state.skip.describe._set true
#  z.t.state.skip._describe
#  # REPLY: "true"
z.t.state.skip.describe._set() {
  z_t_states[skip_describe]=$1
}

# context階層のスキップ状態を取得する
#
# REPLY: true|false
# return: null
#
# example:
#  z.t.state.skip.context._set false
#  z.t.state.skip._context
#  # REPLY: "false"
z.t.state.skip._context() {
  REPLY=${z_t_states[skip_context]}
}

# context階層のスキップ状態を設定する
#
# $1: true|false
# REPLY: null
# return: null
#
# example:
#  z.t.state.skip.context._set true
#  z.t.state.skip._context
#  # REPLY: "true"
z.t.state.skip.context._set() {
  z_t_states[skip_context]=$1
}

# it階層のスキップ状態を取得する
#
# REPLY: true|false
# return: null
#
# example:
#  z.t.state.skip.it._set false
#  z.t.state.skip._it
#  # REPLY: "false"
z.t.state.skip._it() {
  REPLY=${z_t_states[skip_it]}
}

# it階層のスキップ状態を設定する
#
# $1: true|false
# REPLY: null
# return: null
#
# example:
#  z.t.state.skip.it._set true
#  z.t.state.skip._it
#  # REPLY: "true"
z.t.state.skip.it._set() {
  z_t_states[skip_it]=$1
}

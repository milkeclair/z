z_t_states[logged]="false"

# ログが記録されているか確認する
#
# REPLY: ログ出力済みかを表すtrue|false
# return: null
#
# example:
#  z.t.state.logged._set true
#  z.t.state._logged
#  # REPLY: "true"
z.t.state._logged() {
  REPLY=${z_t_states[logged]}
}

# loggedの状態を設定する
#
# $1: true|false
# REPLY: null
# return: null
#
# example:
#  z.t.state.logged._set true
#  z.t.state._logged
#  # REPLY: "true"
z.t.state.logged._set() {
  z_t_states[logged]=$1
}

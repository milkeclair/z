# この任期のsliceをsystemdから再取得する
#
# REPLY: cgroupの絶対パス
# return: 0|1
#
# example:
#  z.governor.adapter.systemd._locate
#  # REPLYの例: /sys/fs/cgroup/user.slice/user-1000.slice/user@1000.service/zgov123.slice
z.governor.adapter.systemd._locate() {
  local group
  z.str.is.match "$zgov_slice" '^zgov[0-9]+\.slice$' || return 1
  group=$(systemctl --user show "$zgov_slice" -p ControlGroup --value) || return 1
  z.str.end_with "$group" "/$zgov_slice" && z.dir.exists "/sys/fs/cgroup$group" || return 1
  REPLY=/sys/fs/cgroup$group
}

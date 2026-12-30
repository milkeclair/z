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
  [[ $zgov_slice == zgov<->.slice ]] || return 1
  group=$(systemctl --user show "$zgov_slice" -p ControlGroup --value) || return 1
  [[ $group == */"$zgov_slice" && -d /sys/fs/cgroup$group ]] || return 1
  REPLY=/sys/fs/cgroup$group
}

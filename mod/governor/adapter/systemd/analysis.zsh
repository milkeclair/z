# 保存した起動IDと稼働状態を照合して共有sliceを特定する
#
# REPLY: cgroupの絶対パスと起動ID
# return: 0（稼働中）、2（停止済み）、1（照合失敗）
#
# example:
#  z.governor.adapter.systemd._locate
#  # REPLYの例: (/sys/fs/cgroup/user.slice/zgov123.slice 739e44211517470daf0664e09a25f02a)
z.governor.adapter.systemd._locate() {
  z.str.is.match "$zgov_slice" '^zgov[0-9]+\.slice$' || return 1
  local details key value
  details=$(systemctl --user show "$zgov_slice" -p ControlGroup -p ActiveState -p InvocationID) || return 1
  local -A unit=()
  while IFS='=' read -r key value; do
    unit[$key]=$value
  done <<< "$details"
  z.is.eq "$unit[ActiveState]" inactive && return 2
  z.is.eq "$unit[ActiveState]" active || return 1
  z.str.is.match "$unit[InvocationID]" '^[a-fA-F0-9]{32}$' || return 1
  if z.is.not.null "$zgov_invocation" && z.is.not.eq "$zgov_invocation" "$unit[InvocationID]"; then
    return 1
  fi
  local group=$unit[ControlGroup]
  z.str.end_with "$group" "/$zgov_slice" && z.dir.exists "/sys/fs/cgroup$group" || return 1
  REPLY=("/sys/fs/cgroup$group" "$unit[InvocationID]")
}

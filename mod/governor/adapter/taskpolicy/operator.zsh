# 管理対象のCPU使用率が設定値を超えているか判定する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter.taskpolicy._pressure
#  # 合計60%、設定25の場合のreturn: 0
z.governor.adapter.taskpolicy._pressure() {
  local -F total=0
  local value
  z.hash.values zgov_pct
  for value in "${REPLY[@]}"; do
    (( total += value ))
  done
  (( total > Z_GOVERNOR_CPU ))
}

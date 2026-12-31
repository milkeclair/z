# OSの観測値が競合を示しているか判定する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter._pressure
#  # Linuxでメモリ制限への到達を検知した場合のreturn: 0
z.governor.adapter._pressure() {
  case $OSTYPE in
    linux*) z.int.is.positive "$zgov_stalled" ;;
    darwin*) z.governor.adapter.taskpolicy._pressure ;;
    *) return 1 ;;
  esac
}

# 共有上限をOSで設定できない場合に単独の起点の優先度を下げるか判定する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter._soft_limit
#  # macOSでCPU目標を超えた場合のreturn: 0
z.governor.adapter._soft_limit() {
  z.str.start_with "$OSTYPE" darwin && z.int.is.positive "$zgov_pressure"
}

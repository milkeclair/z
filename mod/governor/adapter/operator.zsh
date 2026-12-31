# アダプタによる追加の抑制が必要か判定する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter._pressure
#  # Linuxでのreturn: 1
z.governor.adapter._pressure() {
  z.str.start_with "$OSTYPE" darwin && z.governor.adapter.taskpolicy._pressure
}

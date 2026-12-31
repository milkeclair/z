# アダプタによる追加の抑制が必要か判定する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter._pressure
#  # Linuxでのreturn: 1
z.governor.adapter._pressure() {
  case $OSTYPE in
    linux*) z.int.is.positive "$zgov_stalled" ;;
    darwin*) z.governor.adapter.taskpolicy._pressure ;;
    *) return 1 ;;
  esac
}

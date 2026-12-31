# 資源制御を初期化する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter._init
#  # 成功時のreturn: 0
z.governor.adapter._init() {
  case $OSTYPE in
    linux*) z.governor.adapter.systemd._init "$@" ;;
    darwin*) z.governor.adapter.taskpolicy._init "$@" ;;
    *) return 1 ;;
  esac
}

# 管理対象のCPU時間と常駐メモリを更新する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter._observe
#  # 成功時のreturn: 0
z.governor.adapter._observe() {
  case $OSTYPE in
    linux*) z.governor.adapter.systemd._observe "$@" ;;
    darwin*) z.governor.adapter.taskpolicy._observe "$@" ;;
    *) return 1 ;;
  esac
}

# 対象に配分を適用する
#
# $1: 起点PID
# $2: 配分の分母（0で解除）
# $3?: 競合時のCPUWeight（既定100）
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter._limit 123 3
#  # 成功時のreturn: 0
z.governor.adapter._limit() {
  case $OSTYPE in
    linux*) z.governor.adapter.systemd._limit "$@" ;;
    darwin*) z.governor.adapter.taskpolicy._limit "$@" ;;
    *) return 1 ;;
  esac
}

# 任期の制限を解除する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.adapter._release
#  # 成功時のreturn: 0
z.governor.adapter._release() {
  case $OSTYPE in
    linux*) z.governor.adapter.systemd._release "$@" ;;
    darwin*) z.governor.adapter.taskpolicy._release "$@" ;;
    *) return 1 ;;
  esac
}

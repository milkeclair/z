# 準備完了したデーモンが稼働中か確認する
#
# $name: デーモン名
# $scope?: インスタンス名（既定 default）
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon.is.running name=example
#  # 稼働中のreturn: 0
z.daemon.is.running() {
  z.daemon.pid "$@"
}

# ファイルと通信に用いる識別子の形式を確認する
#
# $1: 識別子
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon.is._key example@default
#  # return: 0
z.daemon.is._key() {
  local part='[a-zA-Z0-9][a-zA-Z0-9._-]*'
  z.str.is.match "$1" "^${part}@${part}$"
}

# 準備完了通知が現在のインスタンスのものか確認する
#
# $1: 状態ファイルの接頭辞
# $2: PID
# REPLY: 呼び出し前の値を保持
# return: 0|1
#
# example:
#  z.daemon.is._ready /tmp/run/example@default 123
#  # PIDが一致した場合のreturn: 0
z.daemon.is._ready() {
  local REPLY
  z.file.exists "$1.ready" && z.file.read path="$1.ready" && z.is.eq "$REPLY" "$2"
}

# 管理プロセスが発行した起動予約の期限を確認する
#
# $1: 状態ファイルの接頭辞
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon.is._reserved /tmp/run/demo@default
#  # 予約期限内のreturn: 0
z.daemon.is._reserved() {
  local REPLY
  z.file.exists "$1.reserve" || return 1
  zmodload zsh/datetime || return 1
  z.file.read path="$1.reserve" || return 1
  z.int.is.gt "$REPLY" "$EPOCHSECONDS"
}

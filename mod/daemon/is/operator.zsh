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

# z.wtproxy.stop用のプロキシデーモンを停止する
#
# REPLY: null
# return: デーモンを停止できた場合は0、それ以外は1
#
# example:
#  # 登録済みのデーモンを停止する場合
#  z.wtproxy.stop._daemon
#  # return: 0
z.wtproxy.stop._daemon() {
  z.wtproxy.config.file._default_project || return 1
  z.daemon.stop name=wtproxy scope="$REPLY"
}

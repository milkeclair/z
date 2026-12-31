# プロキシデーモンが動作中か確認する
#
# REPLY: null
# return: デーモンが動作中の場合は0、それ以外は1
#
# example:
#  # 有効な設定があり、登録がない場合
#  z.wtproxy.proxy.is._running
#  # return: 1
z.wtproxy.proxy.is._running() {
  z.wtproxy.config.file._default_project || return 1
  z.daemon.is.running name=wtproxy scope="$REPLY"
}

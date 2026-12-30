# governorが異常終了した任期の制限を解除する
#
# $1: 実行ディレクトリ
# $2: インスタンス名
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.daemon._recover /tmp/example default
#  # 結果: シェルを残して制限を解除する
z.governor.daemon._recover() {
  [[ $2 == default ]] || return 1
  local zgov_dir=$1
  rm -f -- "$zgov_dir/bench.ready"
  z.governor.adapter._release
}

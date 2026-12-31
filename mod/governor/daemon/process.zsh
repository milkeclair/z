# governorが終了した任期の制限を解除する
#
# $1: 実行ディレクトリ
# $2?: インスタンス名（既定 default）
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.daemon._recover /tmp/example default
#  # 結果: シェルを残して制限を解除する
z.governor.daemon._recover() {
  z.is.eq "${2:-default}" default || return 1
  local zgov_dir=$1
  z.is.not.null "$zgov_dir" && z.dir.exists "$zgov_dir" || return 1
  rm -f -- "$zgov_dir/bench.ready"
  z.governor.adapter._release
}

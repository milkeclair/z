# 停止を確認してから後処理へ実行ディレクトリを渡す
#
# $1: 実行ディレクトリ
# $2: 識別子
# $3?: 後処理関数
# REPLY: null
# return: 0|1
#
# example:
#  z.daemon.stop._locked /tmp/run example@default
#  # 停止できた場合のreturn: 0
z.daemon.stop._locked() {
  local dir=$1 key=$2 callback=$3
  if z.daemon._identify "$dir/$key"; then
    z.daemon.broker._ensure "$dir" || return 1
    z.daemon.broker._request "$dir" "stop $key" || return 1
    repeat 100; do
      z.daemon._identify "$dir/$key" || break
      sleep 0.05
    done
    z.daemon._identify "$dir/$key" && return 1
    if z.file.exists "$dir/$key.pid"; then
      z.daemon._finish "$dir/$key" 1 || return 1
    fi
    return 0
  elif z.file.exists "$dir/$key.pid"; then
    z.daemon._finish "$dir/$key" 1
    return
  elif z.is.null "$callback"; then
    return 1
  fi

  z.is.null "$callback" || "$callback" "$dir"
}

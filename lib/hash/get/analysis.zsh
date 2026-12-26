# 指定した値の型名を返す。
#
# $1: 連想配列名
# $path: JSON Pointer。空文字列はルート
# REPLY: string、number、boolean、null、hash、arrayのいずれか
# return: 0|1
#
# example:
#  local -A config=()
#  z.hash.set config path=/roles type=array admin
#  z.hash.get.type config path=/roles
#  # REPLY: array
z.hash.get.type() {
  z.is.eq "$#" 2 || return
  z.hash.store.is.target "$1" || return
  z.hash.path._read "$2" || return
  local z_hash_target=$1

  z.hash.store._kind "$REPLY"
}

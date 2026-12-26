# 型付きデータの格納先として使える変数名を判定する。
#
# $1: 宣言済みの連想配列名
# REPLY: null
# return: 0|1
#
# example:
#  local -A config=()
#  z.hash.store.is.target config
#  # return: 0
z.hash.store.is.target() {
  z.str.is.match "$1" '^[A-Za-z_][A-Za-z0-9_]*$' || return
  if z.str.start_with "$1" z_hash_; then return 1; fi
  z.str.start_with "$parameters[$1]" association
}

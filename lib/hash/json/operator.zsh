# JSON数値として有効な表記か判定する。
#
# $1: 数値の文字列
# REPLY: null
# return: 0|1
#
# example:
#  z.hash.json.is_number '-2.5e3'
#  # return: 0
z.hash.json.is_number() {
  z.str.is.match "$1" '^-?(0|[1-9][0-9]*)([.][0-9]+)?([eE][+-]?[0-9]+)?$'
}

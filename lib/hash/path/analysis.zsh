# path=で指定されたJSON Pointerを返す。
#
# $1: path=とパスの組
# REPLY: 指定されたパス
# return: 0|1
#
# example:
#  z.hash.path._read path=/user/roles/1
#  # REPLY: "/user/roles/1"
z.hash.path._read() {
  z.str.start_with "$1" path= || return
  local pointer=${1#path=}
  z.is.null "$pointer" || z.str.start_with "$pointer" / || return
  z.str.is.match "$pointer" '~([^01]|$)' && return 1

  REPLY=$pointer
}

# JSON Pointerの1要素からキーを復元する。
#
# $1: エスケープ済みのキー
# REPLY: キー
# return: 0
#
# example:
#  z.hash.path._decode 'a~1b'
#  # REPLY: "a/b"
z.hash.path._decode() {
  local tilde='~'
  local key=${1//\~1/\/}
  REPLY=${key//\~0/$tilde}
}

# 一つのキーをJSON Pointerの要素へ変換する。
#
# $1: 元のキー
# REPLY: エスケープ済みのキー
# return: 0
#
# example:
#  z.hash.path._encode 'a/b'
#  # REPLY: "a~1b"
z.hash.path._encode() {
  local tilde='~0' slash='~1'
  local key=${1//\~/$tilde}
  REPLY=${key//\//$slash}
}

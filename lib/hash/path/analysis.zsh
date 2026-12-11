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
  # 固定位置の path= に z.arg.named を使うと、取得・更新のたびに項目の探索が加わる。
  z.str.remove.prefix "$1" path=
  local pointer=$REPLY

  z.is.null "$pointer" || z.str.start_with "$pointer" / || return
  z.str.is.not.match "$pointer" '~([^01]|$)'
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
  # z.str.gsub では辞書の全キーに対して名前付き引数の解析が2回ずつ走る。
  # ~0 を先に戻すと ~01 が / に変わる。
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
  # z.str.gsub では既定値の全キーに対して名前付き引数の解析が2回ずつ走る。
  # / を先に変換すると、そこで加わった ~ まで再変換される。
  local tilde='~0' slash='~1'
  local key=${1//\~/$tilde}
  REPLY=${key//\//$slash}
}

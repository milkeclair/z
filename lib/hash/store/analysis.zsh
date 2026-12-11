# 格納先から、パスの指定項目を取得する。
#
# $1: パス
# $2: kind・value・countまたは子の番号
# REPLY: 格納値
# return: 0|1
#
# example:
#  local -A data=([kind:/user]=hash)
#  local z_hash_target=data
#  z.hash.store._read /user kind
#  # REPLY: hash
z.hash.store._read() {
  local z_hash_key="$2:$1"
  # z.var.hash.has.key の通常の添字では、] や $ を含むキーをそのまま引けない。
  local z_hash_entry="${z_hash_target}[(e)\$z_hash_key]"
  if z.var.exists "$z_hash_entry"; then
    # z.var.get を使うと、スカラーを読んだ場合も返り値が配列になる。
    REPLY=${(P)z_hash_entry}
    return 0
  fi

  z.is.not.null "$z_hash_default" || return
  local z_hash_ancestor=$1
  while true; do
    local z_hash_mask="mask:$z_hash_ancestor"
    local z_hash_mask_entry="${z_hash_target}[(e)\$z_hash_mask]"
    z.var.exists "$z_hash_mask_entry" && return 1
    z.is.null "$z_hash_ancestor" && break
    z_hash_ancestor=${z_hash_ancestor%/*}
  done

  z_hash_entry="${z_hash_default}[(e)\$z_hash_key]"
  z.var.exists "$z_hash_entry" || return
  REPLY=${(P)z_hash_entry}
}

# 指定したパスの種類を返す。空の格納先のルートは辞書として扱う。
#
# $1: パス
# REPLY: 型名
# return: 0|1
#
# example:
#  local -A data=()
#  local z_hash_target=data z_hash_default=""
#  z.hash.store._kind ""
#  # REPLY: hash
z.hash.store._kind() {
  z.hash.store._read "$1" kind && return 0
  z.is.null "$1" || return
  REPLY=hash
}

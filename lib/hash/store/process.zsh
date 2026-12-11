# 指定パスの項目を格納先へ書く。
#
# $1: パス
# $2: 項目名
# $3: 保存する文字列
# REPLY: null
# return: 0
#
# example:
#  local -A data=()
#  local z_hash_target=data
#  z.hash.store._write /user kind hash
#  # 変更後: dataの/userに辞書の型を保存済み
z.hash.store._write() {
  local z_hash_key="$2:$1"
  local z_hash_entry="${z_hash_target}[(e)\$z_hash_key]"
  : "${(P)z_hash_entry::=$3}"
}

# 親に子のパスを追加する。
#
# $1: 親のパス
# $2: 子のパス
# REPLY: null
# return: 0
#
# example:
#  local -A data=()
#  local z_hash_target=data z_hash_default=""
#  z.hash.store._append "" /user
#  # 変更後: ルートの子に/userを登録済み
z.hash.store._append() {
  local z_hash_count=0
  z.hash.store._read "$1" count && z_hash_count=$REPLY
  z.hash.store._write "$1" "$z_hash_count" "$2"
  z.hash.store._write "$1" count "$(( z_hash_count + 1 ))"
}

# 指定パスとその子の保存項目を取り除く。
#
# $1: パス
# REPLY: null
# return: 0
#
# example:
#  local -A data=([kind:/name]=string [value:/name]=Ada)
#  local z_hash_target=data z_hash_default=""
#  z.hash.store._clear /name
#  # 変更後: data=()
z.hash.store._clear() {
  local -a z_hash_pending=("$1")
  local z_hash_pointer z_hash_count z_hash_index

  while (( ${#z_hash_pending} )); do
    z_hash_pointer=$z_hash_pending[-1]
    z_hash_pending[-1]=()

    if z.hash.store._read "$z_hash_pointer" count; then
      z_hash_count=$REPLY
      for (( z_hash_index=0; z_hash_index<z_hash_count; ++z_hash_index )); do
        if z.hash.store._read "$z_hash_pointer" "$z_hash_index"; then
          z_hash_pending+=("$REPLY")
        fi
        unset "${z_hash_target}[$z_hash_index:$z_hash_pointer]"
      done
    fi

    unset "${z_hash_target}[kind:$z_hash_pointer]" "${z_hash_target}[value:$z_hash_pointer]" \
      "${z_hash_target}[count:$z_hash_pointer]" "${z_hash_target}[mask:$z_hash_pointer]"
  done
}

# 指定した値をZshで扱える形で取得する。
#
# $1: 連想配列名
# $path: JSON Pointer。空文字列はルート
# REPLY: スカラーは文字列、配列は要素、辞書はキーと値の組。子のコンテナはJSON文字列
# return: 0|1
#
# example:
#  local -A config=()
#  z.hash.set config path=/roles type=array admin "read only"
#  z.hash.get config path=/roles
#  # REPLY: ("admin" "read only")
z.hash.get() {
  z.is.eq "$#" 2 || return
  z.hash.store.is.target "$1" || return
  z.hash.path._read "$2" || return
  local z_hash_target=$1 z_hash_pointer=$REPLY

  z.hash.store._kind "$z_hash_pointer" || return
  local z_hash_kind=$REPLY
  case $z_hash_kind in
    hash|array)
      local -a z_hash_values=()
      local z_hash_count=0 z_hash_index z_hash_child

      z.hash.store._read "$z_hash_pointer" count && z_hash_count=$REPLY
      for (( z_hash_index=0; z_hash_index<z_hash_count; ++z_hash_index )); do
        z.hash.store._read "$z_hash_pointer" "$z_hash_index" || return
        z_hash_child=$REPLY
        if z.is.eq "$z_hash_kind" hash; then
          z.hash.path._decode "${z_hash_child##*/}"
          z_hash_values+=("$REPLY")
        fi
        z.hash.store._kind "$z_hash_child" || return
        case $REPLY in
          hash|array) z.hash.json._render "$z_hash_child" || return ;;
          *) z.hash.store._read "$z_hash_child" value || return ;;
        esac
        z_hash_values+=("$REPLY")
      done
      REPLY=("${z_hash_values[@]}")
      ;;
    *) z.hash.store._read "$z_hash_pointer" value ;;
  esac
}

# 指定した辞書の直下にあるキーを返す。
#
# $1: 連想配列名
# $path: JSON Pointer。空文字列はルート
# REPLY: キーの配列
# return: 0|1
#
# example:
#  local -A config=()
#  z.hash.set config path=/port type=number 3000
#  z.hash.keys config path=''
#  # REPLY: ("port")
z.hash.keys() {
  z.is.eq "$#" 2 || return
  z.hash.store.is.target "$1" || return
  z.hash.path._read "$2" || return
  local z_hash_target=$1 z_hash_pointer=$REPLY

  z.hash.store._kind "$z_hash_pointer" && z.is.eq "$REPLY" hash || return
  local z_hash_count=0 z_hash_index
  local -a z_hash_keys=()

  z.hash.store._read "$z_hash_pointer" count && z_hash_count=$REPLY
  for (( z_hash_index=0; z_hash_index<z_hash_count; ++z_hash_index )); do
    z.hash.store._read "$z_hash_pointer" "$z_hash_index" || return
    z.hash.path._decode "${REPLY##*/}"
    z_hash_keys+=("$REPLY")
  done
  REPLY=("${z_hash_keys[@]}")
}

# 指定したパスの値を、その配下ごと置き換える。
#
# $1: 宣言済みの連想配列名
# $path: JSON Pointer。空文字列はルート
# $type: string、number、boolean、null、hash、arrayのいずれか
# $@?: 値。arrayでは各引数を文字列の要素として追加する
# REPLY: null
# return: 0|1
#
# example:
#  local -A config=()
#  z.hash.set config path=/port type=number 3000
#  z.hash.get config path=/port
#  # REPLY: "3000"
z.hash.set() {
  z.hash.store.is.target "$1" || return
  z.str.includes "$parameters[$1]" readonly && return 1
  local -a REPLY=()
  z.hash.path._read "$2" || return
  local z_hash_target=$1 z_hash_pointer=$REPLY

  z.str.start_with "$3" type= || return
  z.str.remove.prefix "$3" type=
  local z_hash_kind=$REPLY
  shift 3
  case $z_hash_kind in
    string) z.is.eq "$#" 1 || return ;;
    number) z.is.eq "$#" 1 && z.hash.json.is_number "$1" || return ;;
    boolean) z.is.eq "$#" 1 && { z.is.eq "$1" true || z.is.eq "$1" false; } || return ;;
    null|hash) z.is.eq "$#" 0 || return ;;
    array) ;;
    *) return 1 ;;
  esac

  if z.is.not.null "$z_hash_pointer"; then
    local z_hash_parent=${z_hash_pointer%/*} z_hash_key=${z_hash_pointer##*/}
    z.hash.store._kind "$z_hash_parent" || return
    case $REPLY in
      hash) ;;
      array)
        z.str.is.match "$z_hash_key" '^(0|[1-9][0-9]*)$' || return
        local z_hash_count=0
        z.hash.store._read "$z_hash_parent" count && z_hash_count=$REPLY
        if (( ${#z_hash_key} > ${#z_hash_count} )) || z.int.is.gt "$z_hash_key" "$z_hash_count"; then
          return 1
        fi
        ;;
      *) return 1 ;;
    esac
    if ! z.hash.store._read "$z_hash_pointer" kind; then
      z.hash.store._append "$z_hash_parent" "$z_hash_pointer"
    fi
  fi

  z.hash.store._clear "$z_hash_pointer"
  if z.is.not.null "$z_hash_default"; then
    z.hash.store._write "$z_hash_pointer" mask 1
  fi
  z.hash.store._write "$z_hash_pointer" kind "$z_hash_kind"
  case $z_hash_kind in
    hash) ;;
    array)
      local z_hash_index=0 z_hash_value z_hash_child
      for z_hash_value in "$@"; do
        z_hash_child="$z_hash_pointer/$z_hash_index"
        z.hash.store._write "$z_hash_pointer" "$z_hash_index" "$z_hash_child"
        z.hash.store._write "$z_hash_child" kind string
        z.hash.store._write "$z_hash_child" value "$z_hash_value"
        (( ++z_hash_index ))
      done
      z.hash.store._write "$z_hash_pointer" count "$z_hash_index"
      ;;
    null) z.hash.store._write "$z_hash_pointer" value null ;;
    *) z.hash.store._write "$z_hash_pointer" value "$1" ;;
  esac
}

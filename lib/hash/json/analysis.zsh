# 文字列をJSON文字列として引用する。
#
# $1: 引用する文字列
# REPLY: JSON文字列
# return: 0
#
# example:
#  z.hash.json._quote 'read only'
#  # REPLY: '"read only"'
z.hash.json._quote() {
  local z_hash_quoted='"' z_hash_character z_hash_escape
  for z_hash_character in "${(@s::)1}"; do
    case $z_hash_character in
      '"'|\\) z_hash_quoted+="\\$z_hash_character" ;;
      [$'\x00'-$'\x1f'])
        printf -v z_hash_escape '\\u%04x' "'$z_hash_character"
        z_hash_quoted+=$z_hash_escape
        ;;
      *) z_hash_quoted+=$z_hash_character ;;
    esac
  done
  REPLY="$z_hash_quoted\""
}

# パスの値をJSONとして返す。
#
# $1: パス
# REPLY: JSON文字列
# return: 0|1
#
# example:
#  local -A data=([kind:/item]=string [value:/item]=hello)
#  local z_hash_target=data z_hash_default=""
#  z.hash.json._render /item
#  # REPLY: '"hello"'
z.hash.json._render() {
  local -a z_hash_paths=("$1") z_hash_kinds=() z_hash_counts=() z_hash_indices=()
  local z_hash_output="" z_hash_top z_hash_path z_hash_child

  while (( ${#z_hash_paths} )); do
    z_hash_top=${#z_hash_paths}
    z_hash_path=$z_hash_paths[z_hash_top]

    if (( z_hash_top > ${#z_hash_kinds} )); then
      z.hash.store._kind "$z_hash_path" || return
      case $REPLY in
        hash|array)
          case $REPLY in
            hash) z_hash_output+='{' ;;
            array) z_hash_output+='[' ;;
          esac
          z_hash_kinds+=("$REPLY")
          z_hash_counts+=(0)
          z_hash_indices+=(0)
          z.hash.store._read "$z_hash_path" count && z_hash_counts[z_hash_top]=$REPLY
          ;;
        *)
          local z_hash_kind=$REPLY
          z.hash.store._read "$z_hash_path" value || return
          z.is.eq "$z_hash_kind" string && z.hash.json._quote "$REPLY"
          z_hash_output+=$REPLY
          z_hash_paths[-1]=()
          continue
          ;;
      esac
    fi

    if z.is.eq "$z_hash_indices[z_hash_top]" "$z_hash_counts[z_hash_top]"; then
      case $z_hash_kinds[z_hash_top] in
        hash) z_hash_output+='}' ;;
        array) z_hash_output+=']' ;;
      esac
      z_hash_paths[-1]=()
      z_hash_kinds[-1]=()
      z_hash_counts[-1]=()
      z_hash_indices[-1]=()
      continue
    fi

    (( z_hash_indices[z_hash_top] )) && z_hash_output+=','
    z.hash.store._read "$z_hash_path" "$z_hash_indices[z_hash_top]" || return
    z_hash_child=$REPLY
    if z.is.eq "$z_hash_kinds[z_hash_top]" hash; then
      z.hash.path._decode "${z_hash_child##*/}"
      z.hash.json._quote "$REPLY"
      z_hash_output+="$REPLY:"
    fi
    (( ++z_hash_indices[z_hash_top] ))
    z_hash_paths+=("$z_hash_child")
  done
  REPLY=$z_hash_output
}

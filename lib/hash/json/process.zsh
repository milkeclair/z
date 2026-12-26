# JSONを解析し、成功したときだけ連想配列へ代入する。
#
# $1: 宣言済みの連想配列名
# $2: JSON文字列
# REPLY: ルートの型
# return: 0|1
#
# example:
#  local -A config=()
#  z.hash.json._load config '{"enabled":false}'
#  # REPLY: hash
z.hash.json._load() {
  z.hash.store.is.target "$1" || return
  local z_hash_destination=$1 z_hash_json=$2
  local -i z_hash_offset=1 z_hash_depth=0
  local -A z_hash_parsed=()
  local z_hash_target=z_hash_parsed z_hash_default=""

  z.hash.json._value "" || return
  z.hash.json._skip
  (( z_hash_offset > ${#z_hash_json} )) || return 1
  z.var.hash.entries z_hash_parsed
  set -A "$z_hash_destination" "${REPLY[@]}"
  REPLY=$z_hash_parsed[kind:]
}

# JSONの空白を読み飛ばす。
#
# REPLY: null
# return: 0
#
# example:
#  local z_hash_json='  []' z_hash_offset=1
#  z.hash.json._skip
#  # 変更後: z_hash_offset=3
z.hash.json._skip() {
  while true; do
    case $z_hash_json[z_hash_offset] in
      ' '|$'\t'|$'\r'|$'\n') (( ++z_hash_offset )) ;;
      *) return 0 ;;
    esac
  done
}

# JSON文字列を読み、エスケープを復元する。
#
# REPLY: 復元した文字列
# return: 0|1
#
# example:
#  local z_hash_json='"a b"' z_hash_offset=1
#  z.hash.json._string
#  # REPLY: "a b"
z.hash.json._string() {
  local z_hash_decoded="" z_hash_character z_hash_code z_hash_low
  local z_hash_hex
  (( ++z_hash_offset ))

  while (( z_hash_offset <= ${#z_hash_json} )); do
    z_hash_character=$z_hash_json[z_hash_offset]
    (( ++z_hash_offset ))
    case $z_hash_character in
      '"')
        REPLY=$z_hash_decoded
        return 0
        ;;
      [$'\x00'-$'\x1f']) return 1 ;;
      \\)
        z_hash_character=$z_hash_json[z_hash_offset]
        (( ++z_hash_offset ))
        case $z_hash_character in
          '"'|\\|/) ;;
          b) z_hash_character=$'\b' ;;
          f) z_hash_character=$'\f' ;;
          n) z_hash_character=$'\n' ;;
          r) z_hash_character=$'\r' ;;
          t) z_hash_character=$'\t' ;;
          u)
            z_hash_hex=$z_hash_json[z_hash_offset,z_hash_offset+3]
            z.str.is.match "$z_hash_hex" '^[0-9A-Fa-f]{4}$' || return
            (( z_hash_offset += 4 ))
            z_hash_code=$(( 16#$z_hash_hex ))
            if (( z_hash_code >= 0xD800 && z_hash_code <= 0xDBFF )); then
              z.is.eq "$z_hash_json[z_hash_offset,z_hash_offset+1]" '\u' || return
              (( z_hash_offset += 2 ))
              z_hash_hex=$z_hash_json[z_hash_offset,z_hash_offset+3]
              z.str.is.match "$z_hash_hex" '^[0-9A-Fa-f]{4}$' || return
              z_hash_low=$(( 16#$z_hash_hex ))
              (( z_hash_low >= 0xDC00 && z_hash_low <= 0xDFFF )) || return 1
              (( z_hash_offset += 4 ))
              z_hash_code=$(( 0x10000 + (z_hash_code - 0xD800) * 1024 + z_hash_low - 0xDC00 ))
            elif (( z_hash_code >= 0xDC00 && z_hash_code <= 0xDFFF )); then
              return 1
            fi
            printf -v z_hash_hex '%08x' "$z_hash_code"
            printf -v z_hash_character '%b' "\\U$z_hash_hex"
            ;;
          *) return 1 ;;
        esac
        ;;
    esac

    z_hash_decoded+=$z_hash_character
  done
  return 1
}

# 現在位置のJSON値を解析し、指定したパスに格納する。
#
# $1: 格納するパス
# REPLY: null
# return: 0|1
#
# example:
#  local -A data=()
#  local z_hash_target=data z_hash_default="" z_hash_json=false z_hash_offset=1 z_hash_depth=0
#  z.hash.json._value /enabled
#  # 変更後: /enabledに真偽値falseを保存済み
z.hash.json._value() {
  z.hash.json._skip
  local z_hash_kind z_hash_scalar z_hash_start=$z_hash_offset
  case $z_hash_json[z_hash_offset] in
    '{'|'[')
      # Zshの関数スタックを深い入力で使い切らないようにする。
      local -i z_hash_depth=$(( z_hash_depth + 1 ))
      (( z_hash_depth <= 256 )) || return 1
      case $z_hash_json[z_hash_offset] in
        '{') z_hash_kind=hash ;;
        '[') z_hash_kind=array ;;
      esac
      z.hash.store._write "$1" kind "$z_hash_kind"
      z.hash.json._children "$1" "$z_hash_kind"
      return
      ;;
    '"')
      z.hash.json._string || return
      z_hash_kind=string z_hash_scalar=$REPLY
      ;;
    *)
      while (( z_hash_offset <= ${#z_hash_json} )); do
        case $z_hash_json[z_hash_offset] in
          ,|']'|'}'|' '|$'\n'|$'\r'|$'\t') break ;;
        esac
        (( ++z_hash_offset ))
      done
      z_hash_scalar=$z_hash_json[z_hash_start,z_hash_offset-1]
      case $z_hash_scalar in
        true|false) z_hash_kind=boolean ;;
        null) z_hash_kind=null ;;
        *) z.hash.json.is_number "$z_hash_scalar" || return; z_hash_kind=number ;;
      esac
      ;;
  esac

  z.hash.store._write "$1" kind "$z_hash_kind"
  z.hash.store._write "$1" value "$z_hash_scalar"
}

# オブジェクトまたは配列の子を解析し、子の順序を登録する。
#
# $1: 親のパス
# $2: hashまたはarray
# REPLY: null
# return: 0|1
#
# example:
#  local -A data=()
#  local z_hash_target=data z_hash_default="" z_hash_json='["admin"]' z_hash_offset=1 z_hash_depth=0
#  z.hash.json._children /roles array
#  # 変更後: /roles/0にadminを保存済み
z.hash.json._children() {
  local z_hash_close=']' z_hash_key z_hash_child
  local -i z_hash_index=0
  z.is.eq "$2" hash && z_hash_close='}'
  (( ++z_hash_offset ))
  z.hash.json._skip
  if z.is.eq "$z_hash_json[z_hash_offset]" "$z_hash_close"; then
    (( ++z_hash_offset ))
    return 0
  fi

  while true; do
    if z.is.eq "$2" hash; then
      z.is.eq "$z_hash_json[z_hash_offset]" '"' || return
      z.hash.json._string || return
      z.hash.path._encode "$REPLY"
      z_hash_key=$REPLY
      z.hash.json._skip
      z.is.eq "$z_hash_json[z_hash_offset]" : || return
      (( ++z_hash_offset ))
    else
      z_hash_key=$z_hash_index
    fi

    z_hash_child="$1/$z_hash_key"
    if z.hash.store._read "$z_hash_child" kind; then
      z.hash.store._clear "$z_hash_child"
    else
      z.hash.store._write "$1" "$z_hash_index" "$z_hash_child"
      (( ++z_hash_index ))
    fi
    z.hash.json._value "$z_hash_child" || return
    z.hash.json._skip
    if z.is.eq "$z_hash_json[z_hash_offset]" "$z_hash_close"; then
      (( ++z_hash_offset ))
      z.hash.store._write "$1" count "$z_hash_index"
      return
    fi
    z.is.eq "$z_hash_json[z_hash_offset]" , || return
    (( ++z_hash_offset ))
    z.hash.json._skip
  done
}

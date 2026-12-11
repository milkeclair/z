# インスタンスの属性へ文字列を保存する。
#
# $1: インスタンス参照
# $2: 属性名
# $path?: 辞書・配列属性を更新するパス
# $type?: そのパスに保存する値の型
# $@?: 新しい値
# REPLY: null
# return: 0|1
#
# example:
#  z.cls.draw Counter
#    z.cls.attr count default=0
#  z.cls.drew
#  local counter=""
#  z.cls.new Counter counter
#  $counter.count.set 5
#  # return: 0
#  $counter.count.get
#  # REPLY: "5"
z.cls.instance.call._set() {
  local instance_id=""
  z.cls.instance._resolve "$1" instance_id || return

  local attribute=$2
  if z.var.exists "z_cls_attribute_types[$z_cls_instances[$instance_id]:$attribute]"; then
    shift 2
    z.cls.instance.call._collection "$instance_id" "$attribute" set "$@"
    return
  fi

  z.is.eq "$#" 3 || return
  z.var.exists "z_cls_defaults[$z_cls_instances[$instance_id]:$attribute]" || return
  z_cls_scalars[$instance_id:$2]=$3
}

# クラスの既定値を使って、辞書または配列属性を読み書きする。
#
# $1: インスタンスID
# $2: 属性名
# $3: getまたはset
# $path: 属性内のJSON Pointer
# $type?: 更新する値の型
# $@?: 更新する値
# REPLY: getの結果。setではnull
# return: 0|1
#
# example:
#  # objectがsettings属性を持つインスタンスの場合
#  z.cls.instance.call._collection "$object" settings get path=''
#  # REPLY: settings直下のキーと値
z.cls.instance.call._collection() {
  local attribute_key="$z_cls_instances[$1]:$2"
  local attribute_type=$z_cls_attribute_types[$attribute_key]
  local default_table=$z_cls_defaults[$attribute_key]
  local values="z_cls_hash_${1}_$2"
  local operation=$3
  shift 3

  z.is.eq "$#" 0 && set -- path=
  if z.is.eq "$operation" get; then
    if z.var.exists "$values"; then
      local z_hash_default=$default_table
      z.hash.get "$values" "$@"
    else
      z.hash.get "$default_table" "$@"
    fi
    return
  fi

  local REPLY=""
  z.hash.path._read "$1" || return
  if z.is.null "$REPLY" && z.is.not.eq "$2" "type=$attribute_type"; then
    z.io.error "The root value must be of type $attribute_type."
    return 1
  fi

  local created=false
  if ! z.var.exists "$values"; then
    typeset -gA "$values"
    created=true
  fi
  local z_hash_default=$default_table
  if ! z.hash.set "$values" "$@"; then
    z.is.true "$created" && unset "$values"
    return 1
  fi
}

# メソッドの実行中にselfを渡し、終了時に実行中フラグを解放する。
#
# $1: インスタンス参照
# $2: メソッド名
# $@?: メソッドに渡す引数
# REPLY: メソッドの結果
# return: メソッドの終了コード
#
# example:
#  z.cls.draw Counter
#    z.cls.method fail 'REPLY=reason; return 7'
#  z.cls.drew
#  local counter=""
#  z.cls.new Counter counter
#  $counter.fail
#  # return: 7
#  # REPLY: reason
z.cls.instance.call._run() {
  local z_cls_instance=""
  z.cls.instance._resolve "$1" z_cls_instance || return

  local z_cls_method_key="$z_cls_instances[$z_cls_instance]:$2"
  z.var.exists "z_cls_bodies[$z_cls_method_key]" || return
  local z_cls_body=$z_cls_bodies[$z_cls_method_key]

  local z_cls_self=$1
  shift 2

  local z_cls_activated=false
  if z.is.not.eq "${z_cls_current_instance}" "$z_cls_instance"; then
    local z_cls_current_instance=$z_cls_instance
    z_cls_active[$z_cls_instance]=1
    z_cls_activated=true
  fi

  {
    # EXITトラップには本体と同じ引数を渡す。
    () {
      local -r self=$z_cls_self

      eval "$z_cls_body"
    } "$@"
  } always {
    if z.is.true "$z_cls_activated"; then
      unset "z_cls_active[$z_cls_instance]"
    fi
  }
}

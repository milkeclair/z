# インスタンスの属性値またはクラスの初期値を返す。
#
# $1: インスタンス参照
# $2: 属性名
# $path?: 辞書・配列属性を読むパス
# REPLY: 文字列、配列の要素、辞書のキーと値の組
# return: 0|1
#
# example:
#  z.cls.draw Counter
#    z.cls.attr count default=0
#  z.cls.drew
#  local counter=""
#  z.cls.new Counter counter
#  $counter.count.get
#  # REPLY: "0"
z.cls.instance.call._get() {
  local instance_id=""
  z.cls.instance._resolve "$1" instance_id || return

  local attribute=$2
  local default_key="$z_cls_instances[$instance_id]:$attribute"
  if z.var.exists "z_cls_attribute_types[$default_key]"; then
    shift 2
    z.cls.instance.call._collection "$instance_id" "$attribute" get "$@"
    return
  fi

  z.is.eq "$#" 2 || return
  z.var.exists "z_cls_defaults[$default_key]" || return

  REPLY=${z_cls_scalars[$instance_id:$2]-$z_cls_defaults[$default_key]}
}

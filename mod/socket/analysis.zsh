# 読み取り可能なFDを待つ
#
# $timeout?: 待機時間（1/100秒）
# $@: 監視するFD
# REPLY: 読み取り可能なFDの配列
# return: 0|1
#
# example:
#  z.socket.select timeout=100 11 12
#  # FD11にデータがある場合のREPLY: (11)
z.socket.select() {
  zmodload zsh/zselect || return 1
  local -a args
  local fd
  if [[ $1 == timeout=* ]]; then
    [[ $1 == timeout=<-> ]] || return 1
    args=(-t "${1#timeout=}")
    shift
  fi
  (( $# )) || return 1
  for fd in "$@"; do
    [[ $fd == <3-> ]] || return 1
  done
  local -A ready
  REPLY=()
  zselect -A ready "${args[@]}" "$@" || return 1
  REPLY=("${(@k)ready}")
}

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
  z.arg.named timeout "$@" && local timeout=$REPLY
  z.arg.named.shift timeout "$@"
  local -a fds=("${REPLY[@]}")
  if z.int.is.not.eq ${#fds} $#; then
    z.str.is.match "$timeout" '^[0-9]+$' && z.int.is.eq ${#fds} $(( $# - 1 )) || return 1
    args=(-t "$timeout")
  fi
  z.arg.is.present "${fds[@]}" || return 1
  local fd
  for fd in "${fds[@]}"; do
    z.socket.is._fd "$fd" || return 1
  done
  local -A ready
  REPLY=()
  zselect -A ready "${args[@]}" "${fds[@]}" || return 1
  z.hash.keys ready
}

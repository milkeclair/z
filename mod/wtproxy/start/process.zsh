# z.wtproxy.start用のプロキシデーモンを起動する
#
# REPLY: null
# return: デーモンが動作中の場合は0、それ以外は1
#
# example:
#  # 正しいプロキシデーモンが既に起動済みの場合
#  z.wtproxy.start._daemon
#  # return: 0
z.wtproxy.start._daemon() {
  z.wtproxy.config.file._default_project || return 1
  z.daemon.start name=wtproxy scope="$REPLY" command=z.wtproxy.start._serve
}

# 現在のプロセスでプロキシの待受を処理する
#
# REPLY: null
# return: プロキシが正常終了した場合は0、それ以外は1
#
# example:
#  # 内部デーモンとして実行し、INT/TERMで正常終了した場合
#  z.wtproxy.start._serve
#  # return: 0
z.wtproxy.start._serve() {
  z.wtproxy._config || return 1
  local -A config=("${(@)REPLY}")
  if z.dir.not.exists "$config[state_dir]"; then
    z.dir.make path="$config[state_dir]" || return 1
  fi

  local -A listener_keys=()
  local listener_fds=()
  typeset -g z_wtproxy_serve_state_file=$config[state_file]
  typeset -g z_wtproxy_serve_active_line=""
  typeset -ga z_wtproxy_serve_active_entry=()
  typeset -ga z_wtproxy_serve_pipe_pids=()

  z.wtproxy.port.keys._from_config config
  for port_key in ${(@)REPLY}; do
    z.wtproxy.port._proxy $port_key || return 1
    local proxy_port=$REPLY
    z.io.null z.socket.tcp.listen port=$proxy_port || return 1
    local listener_fd=$REPLY
    listener_keys[$listener_fd]=$port_key
    listener_fds+=($listener_fd)
  done

  z.arg.is.present "${listener_fds[@]}" || return 1
  z.arr.join "${listener_fds[@]}"
  local cleanup="z.wtproxy.start.serve._cleanup $REPLY"
  trap "exit 0" INT TERM
  trap "$cleanup" EXIT

  z.daemon.ready || return 1
  while true; do
    z.daemon.maintain || :
    z.socket.select timeout=100 $listener_fds || continue

    for listener_fd in "${REPLY[@]}"; do
      z.wtproxy.start.serve._accept "$listener_fd" "$listener_keys[$listener_fd]" "${(@)listener_fds}"
    done
  done
}

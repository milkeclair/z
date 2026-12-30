# worktreeポートキーに対応するworktreeポートを割り当てる
#
# $1: worktreeのパス
# $2: worktreeポートキー
# REPLY: 割り当てたポート
# return: ポートを割り当てられた場合は0、それ以外は1
#
# example:
#  # proxy_port_1=3000、既存の割当なし、TCP3001が空いている場合
#  z.wtproxy.port._allocate /tmp/worktree worktree_port_1
#  # REPLY: 3001
#  # return: 0
z.wtproxy.port._allocate() {
  local worktree_path=$1
  local port_key=$2

  z.wtproxy.port._proxy $port_key || return 1
  local base_port=$REPLY

  z.wtproxy.port._used
  local used_ports=("${(@)REPLY}")
  z.wtproxy.port._proxies
  used_ports+=("${(@)REPLY}")

  for ((step=0; step<z_wtproxy_port_range; step++)); do
    local port=$((base_port + step))

    z.wtproxy.port.is._used $port ${used_ports[@]} && continue
    z.wtproxy.port.is._free $port || continue

    REPLY=$port
    return
  done

  z.io.error "No available worktree port for $port_key"
  return 1
}

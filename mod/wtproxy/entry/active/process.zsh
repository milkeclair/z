# 状態のロックを保持しながら有効なエントリを読む
#
# REPLY: エントリのキーと値の組
# return: 有効なエントリを取得できた場合は0、それ以外は1
#
# example:
#  # 状態ファイルのactiveが実在する/tmp/worktreeを指し、エントリが登録済みの場合
#  z.wtproxy.entry.active._locked
#  local -A entry=($REPLY)
#  # entry[path]: "/tmp/worktree"
#  # return: 0
z.wtproxy.entry.active._locked() {
  z.wtproxy.state._load || return 1

  local worktree_path=$z_wtproxy_state_active_path
  z.is.null $worktree_path && return 1
  z.dir.not.exists "$worktree_path" && return 1
  z.wtproxy.state.path._has "$worktree_path" || return 1

  z.wtproxy.state._entry "$worktree_path"
}

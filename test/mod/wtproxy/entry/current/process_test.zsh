source ${z_main}

z.t.describe "z.wtproxy.entry.current._locked"; {
  z.t.context "activateがtrueの場合"; {
    z.t.it "entryを保存してactive pathを更新する"; {
      z.wtproxy.state._init
      z.t.mock name="z.wtproxy.state._load" behavior="z.wtproxy.state._init"
      z.t.mock name="z.wtproxy.entry._ensure" behavior='
        local -A entry=(path "$1" branch "$2" compose_project_name project_feat)
        z.hash.entries entry
      '
      z.t.mock name="z.wtproxy.state._save" behavior="return 0"

      z.wtproxy.entry.current._locked /tmp/worktree feat/example true
      local -A entry=("${(@)REPLY}")

      z.t.expect "$z_wtproxy_state_active_path" /tmp/worktree
      z.t.expect "$entry[path]" /tmp/worktree
    }
  }

  z.t.context "activateがfalseの場合"; {
    z.t.it "active pathを更新しない"; {
      z.wtproxy.state._init
      z.t.mock name="z.wtproxy.state._load" behavior="z.wtproxy.state._init"
      z.t.mock name="z.wtproxy.entry._ensure" behavior='
        local -A entry=(path "$1" branch "$2" compose_project_name project_feat)
        z.hash.entries entry
      '
      z.t.mock name="z.wtproxy.state._save" behavior="return 0"

      z.wtproxy.entry.current._locked /tmp/worktree feat/example false

      z.t.expect "$z_wtproxy_state_active_path" ""
    }
  }
}

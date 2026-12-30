source ${z_main}

z.t.describe "z.wtproxy.state.port._state_key"; {
  z.t.context "worktree pathとport keyを指定した場合"; {
    z.t.it "state keyを返す"; {
      z.wtproxy.state.port._state_key /tmp/worktree worktree_port_1

      z.t.expect.reply "/tmp/worktree|worktree_port_1"
    }
  }
}

z.t.describe "z.wtproxy.state.port._get"; {
  z.t.context "保存済みportがある場合"; {
    z.t.it "portを返す"; {
      z.wtproxy.state._init
      z.wtproxy.state.port._set /tmp/worktree worktree_port_1 3001

      z.wtproxy.state.port._get /tmp/worktree worktree_port_1

      z.t.expect.reply 3001
    }
  }
}

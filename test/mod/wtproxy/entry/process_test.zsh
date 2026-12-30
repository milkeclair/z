source ${z_main}

z.t.describe "z.wtproxy.entry._current"; {
  z.t.context "current worktreeとbranchが取得できる場合"; {
    z.t.it "state lock内のcurrent処理を呼び出す"; {
      z.t.mock name="z.git.wt.current.root" behavior="REPLY=/tmp/worktree"
      z.t.mock name="z.git.branch.label.current" behavior="REPLY=feat/example"
      z.t.mock name="z.wtproxy.state._with_lock"

      z.wtproxy.entry._current activate=true

      z.t.mock.result name="z.wtproxy.state._with_lock"

      z.t.expect.reply.is.arr z.wtproxy.entry.current._locked /tmp/worktree feat/example true
    }
  }
}

z.t.describe "z.wtproxy.entry._active"; {
  z.t.context "呼び出した場合"; {
    z.t.it "state lock内のactive処理を呼び出す"; {
      z.t.mock name="z.wtproxy.state._with_lock"

      z.wtproxy.entry._active

      z.t.mock.result name="z.wtproxy.state._with_lock"

      z.t.expect.reply z.wtproxy.entry.active._locked
    }
  }
}

z.t.describe "z.wtproxy.entry._ensure"; {
  z.t.context "entryが存在しない場合"; {
    z.t.it "portとcompose project名を割り当てる"; {
      z.wtproxy.state._init
      z.t.mock name="z.wtproxy.port._keys" behavior="REPLY=worktree_port_1"
      z.t.mock name="z.wtproxy.port._allocate" behavior="REPLY=3001"
      z.t.mock name="z.wtproxy.entry.compose._name" behavior="REPLY=project_feat"

      z.wtproxy.entry._ensure /tmp/worktree feat/example
      local -A entry=("${(@)REPLY}")

      z.t.expect "$entry[path]" /tmp/worktree
      z.t.expect "$entry[branch]" feat/example
      z.t.expect "$entry[compose_project_name]" project_feat
      z.t.expect "$entry[worktree_port_1]" 3001
    }
  }

  z.t.context "portがすでに存在する場合"; {
    z.t.it "portを再割り当てしない"; {
      z.wtproxy.state._init
      z_wtproxy_state_paths=(/tmp/worktree)
      z_wtproxy_state_compose["/tmp/worktree"]=project_feat
      z.wtproxy.state.port._set /tmp/worktree worktree_port_1 3001
      z.t.mock name="z.wtproxy.port._keys" behavior="REPLY=worktree_port_1"
      z.t.mock name="z.wtproxy.port._allocate" behavior="return 1"

      z.wtproxy.entry._ensure /tmp/worktree feat/example
      local -A entry=("${(@)REPLY}")

      z.t.expect.status.is.true
      z.t.expect "$entry[worktree_port_1]" 3001
    }
  }
}

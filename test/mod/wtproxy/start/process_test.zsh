source ${z_main}

z.t.describe "z.wtproxy.start._daemon"; {
  z.t.it "同じプロジェクトのworktreeはデーモンを共有する"; {
    z.t.mock name="z.wtproxy.config.file._default_project" behavior="REPLY=sample"
    z.t.mock name="z.daemon.start" behavior='[[ "$*" == "name=wtproxy scope=sample command=z.wtproxy.start._serve" ]]'

    z.wtproxy.start._daemon

    z.t.expect.status.is.true
  }

  z.t.it "プロジェクトの特定に失敗した場合は失敗を返す"; {
    z.t.mock name="z.wtproxy.config.file._default_project" behavior="return 1"
    z.wtproxy.start._daemon
    z.t.expect.status.is.false
  }
}

z.t.describe "z.wtproxy.start._serve"; {
  z.t.context "configが取得できない場合"; {
    z.t.it "falseを返す"; {
      disable zmodload 2>/dev/null
      z.t.mock name="zmodload" behavior="return 0"
      z.t.mock name="z.wtproxy._config" behavior="return 1"

      z.wtproxy.start._serve

      z.t.expect.status.is.false
    }
  }

  z.t.context "proxy portが取得できない場合"; {
    z.t.it "listenを開始せずfalseを返す"; {
      local base_dir=/tmp/z_t/wtproxy_serve_proxy_port_failure
      local -A config=(
        state_dir $base_dir/state
      )
      disable zmodload 2>/dev/null
      disable ztcp 2>/dev/null
      z.t.mock name="zmodload" behavior="return 0"
      z.t.mock name="ztcp" behavior="return 0"
      z.t.mock name="z.wtproxy._config" behavior="z.hash.entries config"
      z.t.mock name="z.wtproxy.port.keys._from_config" behavior="REPLY=worktree_port_1"
      z.t.mock name="z.wtproxy.port._proxy" behavior="return 1"

      z.wtproxy.start._serve

      z.t.expect.status.is.false skip_unmock=true
      z.t.mock.result name="ztcp"
      z.t.expect.reply.is.arr
    }
  }

  z.t.context "proxy portをlistenできない場合"; {
    z.t.it "falseを返す"; {
      local base_dir=/tmp/z_t/wtproxy_serve_listen_failure
      local ztcp_calls=$base_dir/ztcp_calls
      local -A config=(
        state_dir $base_dir/state
      )
      z.dir.make path=$base_dir
      z.file.write path=$ztcp_calls content=""
      disable zmodload 2>/dev/null
      disable ztcp 2>/dev/null
      z.t.mock name="zmodload" behavior="return 0"
      z.t.mock name="ztcp" behavior='
        print -r -- "$*" >> /tmp/z_t/wtproxy_serve_listen_failure/ztcp_calls
        return 1
      '
      z.t.mock name="z.wtproxy._config" behavior="z.hash.entries config"
      z.t.mock name="z.wtproxy.port.keys._from_config" behavior="REPLY=worktree_port_1"
      z.t.mock name="z.wtproxy.port._proxy" behavior="REPLY=3000"

      z.wtproxy.start._serve

      z.t.expect.status.is.false skip_unmock=true
      z.file.read path=$ztcp_calls
      z.t.expect.reply "-l 3000"
    }
  }


  z.t.context "listenerのselectに失敗した場合"; {
    z.t.it "falseを返してcleanupする"; {
      local base_dir=/tmp/z_t/wtproxy_serve_select_failure
      local cleanup_calls=$base_dir/cleanup_calls
      local -A config=(
        state_dir $base_dir/state
      )
      z.dir.make path=$base_dir
      z.file.write path=$cleanup_calls content=""
      disable zmodload 2>/dev/null
      disable zselect 2>/dev/null
      disable ztcp 2>/dev/null
      z.t.mock name="zmodload" behavior="return 0"
      z.t.mock name="ztcp" behavior="REPLY=11"
      z.t.mock name="z.daemon.ready" behavior="return 1"
      z.t.mock name="z.wtproxy._config" behavior="z.hash.entries config"
      z.t.mock name="z.wtproxy.port.keys._from_config" behavior="REPLY=worktree_port_1"
      z.t.mock name="z.wtproxy.port._proxy" behavior="REPLY=3000"
      z.t.mock name="z.wtproxy.start.serve._cleanup" behavior="print -r -- \"\$*\" >> /tmp/z_t/wtproxy_serve_select_failure/cleanup_calls"

      (z.wtproxy.start._serve)

      z.t.expect.status.is.false skip_unmock=true
      z.file.read path=$cleanup_calls
      z.t.expect.reply "11"
    }
  }
  z.t.context "listenerがreadyになった場合"; {
    z.t.it "対応するworktree port keyでacceptを呼び出してcleanupする"; {
      local base_dir=/tmp/z_t/wtproxy_serve_accept
      local accept_calls=$base_dir/accept_calls
      local cleanup_calls=$base_dir/cleanup_calls
      local ztcp_calls=$base_dir/ztcp_calls
      local zmodload_calls=$base_dir/zmodload_calls
      local zselect_calls=$base_dir/zselect_calls
      local -A config=(
        state_dir $base_dir/state
      )
      z.dir.make path=$base_dir
      z.file.write path=$accept_calls content=""
      z.file.write path=$cleanup_calls content=""
      z.file.write path=$ztcp_calls content=""
      z.file.write path=$zmodload_calls content=""
      z.file.write path=$zselect_calls content=""
      disable zmodload 2>/dev/null
      disable zselect 2>/dev/null
      disable ztcp 2>/dev/null
      z.t.mock name="zmodload" behavior='
        print -r -- "$*" >> /tmp/z_t/wtproxy_serve_accept/zmodload_calls
      '
      z.t.mock name="z.daemon.ready" behavior=":"
      z.t.mock name="zselect" behavior='
        print -r -- "$*" >> /tmp/z_t/wtproxy_serve_accept/zselect_calls
        eval "$2[12]=1"
      '
      z.t.mock name="ztcp" behavior='
        print -r -- "$*" >> /tmp/z_t/wtproxy_serve_accept/ztcp_calls
        if z.is.eq "$1" "-l" && z.is.eq "$2" "3000"; then
          REPLY=11
        elif z.is.eq "$1" "-l" && z.is.eq "$2" "3002"; then
          REPLY=12
        fi
      '
      z.t.mock name="z.wtproxy._config" behavior="z.hash.entries config"
      z.t.mock name="z.wtproxy.port.keys._from_config" behavior="REPLY=(\"worktree_port_1\" \"worktree_port_2\")"
      z.t.mock name="z.wtproxy.port._proxy" behavior='
        if z.is.eq "$1" "worktree_port_1"; then
          REPLY=3000
        elif z.is.eq "$1" "worktree_port_2"; then
          REPLY=3002
        else
          return 1
        fi
      '
      z.t.mock name="z.wtproxy.start.serve._accept" behavior='
        print -r -- "$*" >> /tmp/z_t/wtproxy_serve_accept/accept_calls
        exit 0
      '
      z.t.mock name="z.wtproxy.start.serve._cleanup" behavior='
        print -r -- "$*" >> /tmp/z_t/wtproxy_serve_accept/cleanup_calls
      '

      (z.wtproxy.start._serve)
      z.t.expect.status.is.true skip_unmock=true
      z.file.read path=$zmodload_calls
      local zmodload_content=$REPLY
      z.file.read path=$ztcp_calls
      local ztcp_content=$REPLY
      z.file.read path=$zselect_calls
      local zselect_content=$REPLY
      z.file.read path=$accept_calls
      local accept_content=$REPLY
      z.file.read path=$cleanup_calls
      local cleanup_content=$REPLY

      z.t.expect.includes "$zmodload_content" "zsh/net/tcp" skip_unmock=true
      z.t.expect.includes "$zmodload_content" "zsh/zselect" skip_unmock=true
      z.t.expect.includes "$ztcp_content" "-l 3000" skip_unmock=true
      z.t.expect.includes "$ztcp_content" "-l 3002" skip_unmock=true
      z.t.expect "$zselect_content" "-A ready -t 100 11 12" skip_unmock=true
      z.t.expect "$accept_content" "12 worktree_port_2 11 12" skip_unmock=true
      z.t.expect "$cleanup_content" "11 12"
    }
  }
}

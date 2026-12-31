source ${z_main}

z.t.describe "z.daemon.prepare"; {
  z.t.it "所有者専用の実行ディレクトリを作る"; {
    local dir=$(mktemp -d /tmp/zdaemon.XXXXXXXX)
    [[ -d $dir ]] || return 1
    local Z_DAEMON_DIR=$dir/run
    {
      z.daemon.prepare
      z.t.expect.reply "$Z_DAEMON_DIR"
      chmod 755 "$Z_DAEMON_DIR"
      z.daemon.prepare
      z.t.expect.status.is.false
    } always {
      rmdir "$Z_DAEMON_DIR" "$dir"
    }
  }
}

z.t.describe "z.daemon.start"; {
  z.t.it "同時起動を1件にまとめ、管理プロセス停止後も同じ常駐処理を見つける"; {
    local output=$(command zsh -f "$Z_ROOT/test/mod/daemon/lifecycle.zsh")
    z.t.expect "$output" pass
  }

  z.t.it "不正な識別子のパスを使わない"; {
    z.daemon.start name=../worker command=z.version
    z.t.expect.status.is.false
    z.daemon.start name=worker scope=../worker command=z.version
    z.t.expect.status.is.false
  }
}

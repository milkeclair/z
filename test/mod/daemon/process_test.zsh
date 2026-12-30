source ${z_main}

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

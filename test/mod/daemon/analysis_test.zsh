source ${z_main}

z.t.describe "z.daemon.identify"; {
  z.t.it "省略した接頭辞と相対パスを拒否する"; {
    z.daemon.identify
    z.t.expect.status.is.false
    z.daemon.identify worker
    z.t.expect.status.is.false
  }
}

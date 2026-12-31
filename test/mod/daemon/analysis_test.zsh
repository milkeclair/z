source ${z_main}

z.t.describe "z.daemon._identify"; {
  z.t.it "省略した接頭辞と相対パスを拒否する"; {
    z.daemon._identify
    z.t.expect.status.is.false
    z.daemon._identify worker
    z.t.expect.status.is.false
  }
}

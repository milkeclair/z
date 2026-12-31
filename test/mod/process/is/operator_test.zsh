source ${z_main}

z.t.describe "z.process.is.running"; {
  z.t.it "プロセス情報を所定の形式で返す"; {
    z.process.is.running pid=$$
    z.t.expect.status.is.true
    z.process.is.running pid=0
    z.t.expect.status.is.false
  }
}

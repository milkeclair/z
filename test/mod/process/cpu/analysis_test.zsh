source ${z_main}

z.t.describe "z.process.cpu.time"; {
  z.t.it "プロセス情報を所定の形式で返す"; {
    z.process.cpu.time pid=$$
    [[ $REPLY == <-> ]]
    z.t.expect.status.is.true
  }
}

source ${z_main}

z.t.describe "z.process.adapter._ps"; {
  z.t.it "プロセス情報を所定の形式で返す"; {
    z.t.mock name=ps behavior='print "01:02:03.25"'
    z.process.adapter._ps 123 cpu
    z.t.expect.reply 3723250000
  }
}

source ${z_main}

z.t.describe "z.process.memory.rss"; {
  z.t.it "プロセス情報を所定の形式で返す"; {
    z.process.memory.rss pid=$$
    [[ $REPLY == <1-> ]]
    z.t.expect.status.is.true
  }
}

source ${z_main}

z.t.describe "z.socket.select"; {
  z.t.it "FDの後ろのtimeoutも読み取り、準備済みのFDを返す"; {
    local fd=""
    exec {fd}</dev/null
    {
      z.socket.select "$fd" timeout=0
      z.t.expect.reply "$fd"
      z.socket.select "$fd"
      z.t.expect.reply "$fd"
    } always {
      exec {fd}<&-
    }
  }

  z.t.it "FDの省略、無効なFD、空・重複・負のtimeoutを拒否する"; {
    z.socket.select timeout=0
    z.t.expect.status.is.false
    z.socket.select timeout=0 1
    z.t.expect.status.is.false
    local fd=""
    exec {fd}</dev/null
    {
      z.socket.select timeout= "$fd"
      z.t.expect.status.is.false
      z.socket.select timeout=0 timeout=1 "$fd"
      z.t.expect.status.is.false
      z.socket.select timeout=-1 "$fd"
      z.t.expect.status.is.false
    } always {
      exec {fd}<&-
    }
  }
}

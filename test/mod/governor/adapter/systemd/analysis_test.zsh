source ${z_main}

z.t.describe "z.governor.adapter.systemd._locate"; {
  z.t.it "同名の別世代に制限を適用しない"; {
    local zgov_slice=zgov123.slice zgov_invocation=11111111111111111111111111111111
    z.t.mock name=systemctl behavior='print -l ActiveState=active InvocationID=22222222222222222222222222222222 ControlGroup=/user.slice/zgov123.slice'
    z.t.mock name=z.dir.exists behavior='return 0'
    z.governor.adapter.systemd._locate
    z.t.expect.status.is.false
  }

  z.t.it "停止したsliceと照会失敗を区別する"; {
    local zgov_slice=zgov123.slice
    z.t.mock name=systemctl behavior='print ActiveState=inactive'
    z.governor.adapter.systemd._locate
    z.t.expect.status 2
  }
}

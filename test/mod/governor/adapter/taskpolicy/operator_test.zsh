source ${z_main}

z.t.describe "z.governor.adapter.taskpolicy._pressure"; {
  z.t.it "単独のシェルでも指定したCPU目標に応じて判定する"; {
    local -A zgov_pct=(101 60.0)
    local Z_GOVERNOR_CPU=25
    z.governor.adapter.taskpolicy._pressure
    z.t.expect.status.is.true
    Z_GOVERNOR_CPU=70
    z.governor.adapter.taskpolicy._pressure
    z.t.expect.status.is.false
  }

  z.t.it "全シェルの合計が設定値を超えた時に抑制する"; {
    local -A zgov_pct=(101 10.50 102 14.50)
    local Z_GOVERNOR_CPU=25
    z.governor.adapter.taskpolicy._pressure
    z.t.expect.status.is.false
    zgov_pct[102]=14.51
    z.governor.adapter.taskpolicy._pressure
    z.t.expect.status.is.true
  }
}

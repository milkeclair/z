source ${z_main}

z.t.describe "z.governor.config._parse"; {
  z.t.it "順不同の2つの割合を受け取る"; {
    z.governor.config._parse memory_per=100 cpu_per=1
    z.t.expect.reply.is.arr 1 100
  }

  z.t.it "未指定・範囲外・重複・単位つきを拒否する"; {
    z.governor.config._parse cpu_per=10 2>/dev/null
    z.t.expect.status.is.false
    z.governor.config._parse cpu_per=10 cpu_per=20 2>/dev/null
    z.t.expect.status.is.false
    z.governor.config._parse memory_per=0 cpu_per=10 2>/dev/null
    z.t.expect.status.is.false
    z.governor.config._parse memory_per=101 cpu_per=10 2>/dev/null
    z.t.expect.status.is.false
    z.governor.config._parse memory_per=20 cpu_per=10% 2>/dev/null
    z.t.expect.status.is.false
  }
}

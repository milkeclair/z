source ${z_main}

z.t.describe "z.process.scope.systemd._create"; {
  z.t.it "slice以外の配置先を拒否する"; {
    z.process.scope.systemd._create ../bad.slice
    z.t.expect.status.is.false
  }
}

z.t.describe "z.process.scope.systemd.enter"; {
  z.t.it "参加できなければ起点を返さず失敗する"; {
    z.t.mock name=z.process.scope.systemd._create behavior="return 1"
    z.process.scope.systemd.enter ../bad.slice 2>/dev/null
    z.t.expect.status.is.false
  }
}

z.t.describe "z.process.scope.systemd.limit"; {
  z.t.it "作成時にCPUとメモリを渡す"; {
    local request=""
    z.t.mock name=z.process.scope.systemd._call behavior='request="$*"'
    z.process.scope.systemd.limit unit=test.slice cpu=200 memory=300 create=true
    z.t.expect "$request" 'StartTransientUnit ssa(sv)a(sa(sv)) test.slice fail 2 CPUQuotaPerSecUSec t 200 MemoryHigh t 300 0'
  }

  z.t.it "更新時はCPUだけを変更できる"; {
    local request=""
    z.t.mock name=z.process.scope.systemd._call behavior='request="$*"'
    z.process.scope.systemd.limit unit=test.scope cpu=100
    z.t.expect "$request" 'SetUnitProperties sba(sv) test.scope true 1 CPUQuotaPerSecUSec t 100'
  }

  z.t.it "CPUの指定漏れと不正なメモリを拒否する"; {
    z.process.scope.systemd.limit unit=test.scope
    z.t.expect.status.is.false
    z.process.scope.systemd.limit unit=test.scope cpu=100 memory=bad
    z.t.expect.status.is.false
  }

  z.t.it "CPU上限と競合時の重みを一括で更新する"; {
    local request=""
    z.t.mock name=z.process.scope.systemd._call behavior='request="$*"'
    z.process.scope.systemd.limit unit=test.scope cpu=100000 weight=200
    z.t.expect "$request" 'SetUnitProperties sba(sv) test.scope true 2 CPUQuotaPerSecUSec t 100000 CPUWeight t 200'
  }

  z.t.it "範囲外の重みをsystemdに渡さない"; {
    z.t.mock name=z.process.scope.systemd._call behavior="return 0"
    z.process.scope.systemd.limit unit=test.scope cpu=100000 weight=10001
    z.t.expect.status.is.false
  }
}

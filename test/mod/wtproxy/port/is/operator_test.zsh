source ${z_main}

z.t.describe "z.wtproxy.port.is._used"; {
  z.t.context "指定したportがused portsに含まれる場合"; {
    z.t.it "trueを返す"; {
      z.wtproxy.port.is._used 3000 3001 3000

      z.t.expect.status.is.true
    }
  }

  z.t.context "指定したportがused portsに含まれない場合"; {
    z.t.it "falseを返す"; {
      z.wtproxy.port.is._used 3002 3001 3000

      z.t.expect.status.is.false
    }
  }
}

z.t.describe "z.wtproxy.port.is._free"; {
  z.t.context "portをlistenできる場合"; {
    z.t.it "closeしてtrueを返す"; {
      z.t.mock name="ztcp" behavior='
        if z.is.eq "$1" "-l"; then
          REPLY=12
        fi
      '

      z.wtproxy.port.is._free 41080

      z.t.expect.status.is.true skip_unmock=true
      z.t.mock.result name="ztcp"
      z.t.expect.reply.is.arr "-l 41080" "-c 12"
    }
  }

  z.t.context "portをlistenできない場合"; {
    z.t.it "falseを返す"; {
      z.t.mock name="ztcp" behavior="return 1"

      z.wtproxy.port.is._free 41080

      z.t.expect.status.is.false
    }
  }
}

source ${z_main}

z.t.describe "z.hash.get.type"; {
  z.t.context "同じ文字列で取得できる値に異なる型が付いている場合"; {
    z.t.it "文字列と真偽値を区別する"; {
      local -A config=()
      z.hash.set config path=/text type=string false
      z.hash.set config path=/enabled type=boolean false

      z.hash.get.type config path=/text

      z.t.expect.reply string

      z.hash.get.type config path=/enabled

      z.t.expect.reply boolean
    }
  }

  z.t.context "nullが保存されている場合"; {
    z.t.it "そのパスはnull型として取得できる"; {
      local -A config=()
      z.hash.set config path=/value type=null

      z.hash.get.type config path=/value

      z.t.expect.reply null
    }
  }

  z.t.context "パスが存在しない場合"; {
    z.t.it "失敗する"; {
      local -A config=()

      z.hash.get.type config path=/missing

      z.t.expect.status.is.false
    }
  }
}

source ${z_main}

z.t.describe "z.hash.set"; {
  z.t.context "辞書をスカラーで置き換える場合"; {
    z.t.it "置き換えた辞書の子パスを解放する"; {
      local -A config=()
      z.hash.set config path=/user type=hash
      z.hash.set config path=/user/name type=string Ada

      z.hash.set config path=/user type=boolean false
      z.hash.get config path=/user/name

      z.t.expect.status.is.false
    }
  }

  z.t.context "配列の末尾を指定する場合"; {
    z.t.it "追加した辞書を通じて子パスにアクセスできる"; {
      local -A config=()
      z.hash.set config path=/roles type=array employee
      z.hash.set config path=/roles/1 type=hash
      z.hash.set config path=/roles/1/team type=string ops

      z.hash.get config path=/roles/1/team

      z.t.expect.reply ops
    }
  }

  z.t.context "配列の範囲外を指定する場合"; {
    z.t.it "空きのある配列の作成を拒否する"; {
      local -A config=()
      z.hash.set config path=/roles type=array employee

      z.hash.set config path=/roles/2 type=string manager

      z.t.expect.status.is.false
    }
  }

  z.t.context "数値の書式が正しくない場合"; {
    z.t.it "更新に失敗して元の値を保持する"; {
      local -A config=()
      z.hash.set config path=/port type=number 3000

      z.hash.set config path=/port type=number 03000

      z.t.expect.status.is.false

      z.hash.get config path=/port

      z.t.expect.reply 3000
    }
  }
}

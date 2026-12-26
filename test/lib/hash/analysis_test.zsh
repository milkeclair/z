source ${z_main}

z.t.describe "z.hash.get"; {
  z.t.context "配列を取得する場合"; {
    z.t.it "要素の順序と空文字列を保ってZsh配列に代入できる"; {
      local -A config=()
      z.hash.set config path=/tags type=array 'read only' ''

      z.hash.get config path=/tags
      local -a tags=("${REPLY[@]}")

      z.t.expect "${#tags}" 2
      z.t.expect "$tags[1]" 'read only'
      z.t.expect.is.null "$tags[2]"
    }
  }

  z.t.context "辞書を取得する場合"; {
    z.t.it "キーと値の組をZsh連想配列に代入できる"; {
      local -A config=()
      z.hash.set config path=/user type=hash
      z.hash.set config 'path=/user/display name' type=string ''
      z.hash.set config path=/user/roles type=array 'read only'

      z.hash.get config path=/user
      local -A user=("${REPLY[@]}")

      z.t.expect "${#user}" 2
      z.t.expect.is.null "$user[display name]"
      z.t.expect "$user[roles]" '["read only"]'
    }
  }

  z.t.context "キーにスラッシュやチルダがある場合"; {
    z.t.it "パスのエスケープから元のキーを解決する"; {
      local -A config=()
      z.hash.set config path=/a~1b~0 type=string found

      z.hash.get config path=/a~1b~0

      z.t.expect.reply found
    }
  }

  z.t.context "空のコンテナを取得する場合"; {
    z.t.it "空の配列を返す"; {
      local -A config=()
      z.hash.set config path=/empty type=array

      z.hash.get config path=/empty
      local -a items=("${REPLY[@]}")

      z.t.expect "${#items}" 0
    }
  }
}

z.t.describe "z.hash.keys"; {
  z.t.context "辞書に子の辞書がある場合"; {
    z.t.it "直下のキーだけを返す"; {
      local -A config=()
      z.hash.set config path=/a~1b type=hash
      z.hash.set config path=/a~1b/child type=number 2

      z.hash.keys config path=
      local -a keys=("${REPLY[@]}")

      z.t.expect "${#keys}" 1
      z.t.expect "$keys[1]" 'a/b'
    }
  }
}

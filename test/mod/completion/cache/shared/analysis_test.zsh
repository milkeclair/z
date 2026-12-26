source ${z_main}

z.t.describe "z.completion.cache.shared._sha256"; {
  z.t.context "標準入力を指定した場合"; {
    z.t.it "入力のSHA-256を出力する"; {
      local output=$(z.io.oneline abc | z.completion.cache.shared._sha256)

      z.t.expect.includes "$output" "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    }
  }
}

z.t.describe "z.completion.cache.shared._directory"; {
  z.t.context "キャッシュ先を取得する場合"; {
    z.t.it "取得だけではディレクトリを作成しない"; {
      local root=$(mktemp -d)
      local -x XDG_CACHE_HOME="$root/cache"

      z.completion.cache.shared._directory
      local dir=$REPLY
      z.dir.not.exists "$dir"

      z.t.expect.status.is.true
      z.t.expect.includes "$dir" "$XDG_CACHE_HOME/z/completion/"
      z.dir.remove path="$root"
    }
  }
}

z.t.describe "z.completion.cache.shared._key"; {
  z.t.context "ソースが存在しない場合"; {
    z.t.it "falseを返す"; {
      local root=$(mktemp -d)
      local original_z_root=$z_root
      z_root=$root

      z.completion.cache.shared._key

      z.t.expect.status.is.false
      z_root=$original_z_root
      z.dir.remove path="$root"
    }
  }

  z.t.context "整列オプションと同じ関数名を追加した場合"; {
    z.t.it "関数名をキーに含める"; {
      z.completion.cache.shared._key
      local original_key=$REPLY
      function 'by=asc' { :; }

      {
        z.completion.cache.shared._key
        local updated_key=$REPLY

        z.t.expect.not "$updated_key" "$original_key"
      } always {
        unfunction 'by=asc'
      }
    }
  }
}

z.t.describe "z.completion.cache.shared._digest"; {
  z.t.context "ファイルが存在する場合"; {
    z.t.it "内容のSHA-256を返す"; {
      local root=$(mktemp -d)
      z.file.write path="$root/result" content=abc

      z.completion.cache.shared._digest "$root/result"

      z.t.expect.reply "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
      z.dir.remove path="$root"
    }
  }

  z.t.context "ファイルが存在しない場合"; {
    z.t.it "falseを返す"; {
      local root=$(mktemp -d)

      z.completion.cache.shared._digest "$root/missing" 2>/dev/null

      z.t.expect.status.is.false
      z.dir.remove path="$root"
    }
  }
}

z.t.describe "z.completion.cache.shared._parse_digest"; {
  z.t.context "正しいSHA-256の出力の場合"; {
    z.t.it "SHA-256の部分を返す"; {
      z.completion.cache.shared._parse_digest "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  -"

      z.t.expect.reply "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    }
  }

  z.t.context "不正なSHA-256の出力の場合"; {
    z.t.it "falseを返す"; {
      z.completion.cache.shared._parse_digest "invalid  -"

      z.t.expect.status.is.false
    }
  }
}

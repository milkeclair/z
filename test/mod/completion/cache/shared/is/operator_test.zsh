source ${z_main}

z.t.describe "z.completion.cache.shared.is._private_dir"; {
  z.t.context "自身が所有する700のディレクトリの場合"; {
    z.t.it "trueを返す"; {
      local dir=$(mktemp -d)
      zmodload zsh/stat

      z.completion.cache.shared.is._private_dir "$dir"

      z.t.expect.status.is.true
      z.dir.remove path="$dir"
    }
  }

  z.t.context "他者が読み取れるディレクトリの場合"; {
    z.t.it "falseを返す"; {
      local dir=$(mktemp -d)
      zmodload zsh/stat
      z.perm path="$dir" mode=755

      z.completion.cache.shared.is._private_dir "$dir"

      z.t.expect.status.is.false
      z.dir.remove path="$dir"
    }
  }
}

z.t.describe "z.completion.cache.shared.is._owned_file"; {
  z.t.context "自身が所有する通常ファイルの場合"; {
    z.t.it "trueを返す"; {
      local dir=$(mktemp -d)
      z.file.make path="$dir/result"

      z.completion.cache.shared.is._owned_file "$dir/result"

      z.t.expect.status.is.true
      z.dir.remove path="$dir"
    }
  }

  z.t.context "シンボリックリンクの場合"; {
    z.t.it "falseを返す"; {
      local dir=$(mktemp -d)
      z.file.make path="$dir/result"
      ln -s "$dir/result" "$dir/link"

      z.completion.cache.shared.is._owned_file "$dir/link"

      z.t.expect.status.is.false
      z.dir.remove path="$dir"
    }
  }
}

z.t.describe "z.completion.cache.shared.is._hit"; {
  z.t.context "キーと結果のSHA-256が一致する場合"; {
    z.t.it "trueを返す"; {
      local dir=$(mktemp -d)
      z.file.write path="$dir/result" content=abc
      z.file.write path="$dir/manifest" content="key ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"

      z.completion.cache.shared.is._hit dir="$dir" key=key

      z.t.expect.status.is.true
      z.dir.remove path="$dir"
    }
  }

  z.t.context "キーが異なる場合"; {
    z.t.it "falseを返す"; {
      local dir=$(mktemp -d)
      z.file.write path="$dir/result" content=abc
      z.file.write path="$dir/manifest" content="old ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"

      z.completion.cache.shared.is._hit dir="$dir" key=key

      z.t.expect.status.is.false
      z.dir.remove path="$dir"
    }
  }

  z.t.context "結果が破損している場合"; {
    z.t.it "falseを返す"; {
      local dir=$(mktemp -d)
      z.file.write path="$dir/result" content=corrupt
      z.file.write path="$dir/manifest" content="key ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"

      z.completion.cache.shared.is._hit dir="$dir" key=key

      z.t.expect.status.is.false
      z.dir.remove path="$dir"
    }
  }

  z.t.context "manifestが存在しない場合"; {
    z.t.it "falseを返す"; {
      local dir=$(mktemp -d)
      z.file.write path="$dir/result" content=abc

      z.completion.cache.shared.is._hit dir="$dir" key=key

      z.t.expect.status.is.false
      z.dir.remove path="$dir"
    }
  }
}

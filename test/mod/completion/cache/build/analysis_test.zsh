source ${z_main}

z.t.describe "z.completion.cache.build._sources"; {
  z.t.context "coreとlib、modにソースが存在する場合"; {
    z.t.it "Zshソースを返し他のファイルを除外する"; {
      local root=$(mktemp -d)
      local original_z_root=$z_root
      z_root=$root
      z.dir.make path="$root/lib/example"
      z.dir.make path="$root/mod/example"
      z.dir.make path="$root/test"
      z.file.make path="$root/main.zsh"
      z.file.make path="$root/lib/example/process.zsh"
      z.file.make path="$root/mod/example/process.zsh"
      z.file.make path="$root/mod/example/README.md"
      z.file.make path="$root/test/example_test.zsh"

      z.completion.cache.build._sources
      z.arr.join.line "${REPLY[@]}"

      z.t.expect.reply "$root/main.zsh"$'\n'"$root/lib/example/process.zsh"$'\n'"$root/mod/example/process.zsh"
      z_root=$original_z_root
      z.dir.remove path="$root"
    }
  }

  z.t.context "ソースが存在しない場合"; {
    z.t.it "空の配列を返す"; {
      local root=$(mktemp -d)
      local original_z_root=$z_root
      z_root=$root

      z.completion.cache.build._sources

      z.t.expect.reply.is.null
      z_root=$original_z_root
      z.dir.remove path="$root"
    }
  }
}

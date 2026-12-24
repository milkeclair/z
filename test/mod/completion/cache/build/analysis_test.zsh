source ${z_main}

z.t.describe "z.completion.cache.build._sources"; {
  z.t.it "coreとlib、modのZshソースだけを返す"; {
    local root=$(mktemp -d)
    local z_root=$root
    z.dir.make path="$root/lib/example"
    z.dir.make path="$root/mod/example"
    z.dir.make path="$root/test"
    z.file.make path="$root/main.zsh"
    z.file.make path="$root/lib/example/process.zsh"
    z.file.make path="$root/mod/example/process.zsh"
    z.file.make path="$root/mod/example/README.md"
    z.file.make path="$root/test/example_test.zsh"

    z.completion.cache.build._sources
    local files=("${REPLY[@]}")
    z.dir.remove path="$root"

    z.t.expect "${files[1]}" "$root/main.zsh"
    z.t.expect "${files[2]}" "$root/lib/example/process.zsh"
    z.t.expect "${files[3]}" "$root/mod/example/process.zsh"
    z.t.expect "${#files}" 3
  }
}

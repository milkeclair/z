source ${z_main}

z.t.describe "z.completion.cache.shared.is._private_dir"; {
  z.t.it "自身が所有する700の実ディレクトリのみ受け入れる"; {
    local dir=$(mktemp -d)
    zmodload zsh/stat
    z.completion.cache.shared.is._private_dir "$dir"
    local private=$?
    z.perm path="$dir" mode=755
    z.completion.cache.shared.is._private_dir "$dir"
    local public=$?
    z.dir.remove path="$dir"
    z.t.expect "$private" 0
    z.t.expect "$public" 1
  }
}

z.t.describe "z.completion.cache.shared.is._owned_file"; {
  z.t.it "シンボリックリンクを拒否する"; {
    local dir=$(mktemp -d)
    z.file.make path="$dir/result"
    ln -s "$dir/result" "$dir/link"
    z.completion.cache.shared.is._owned_file "$dir/result"
    local owned=$?
    z.completion.cache.shared.is._owned_file "$dir/link"
    local linked=$?
    z.dir.remove path="$dir"
    z.t.expect "$owned" 0
    z.t.expect "$linked" 1
  }
}

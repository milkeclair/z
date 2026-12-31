source ${z_main}

z.t.describe "z.governor.daemon._recover"; {
  z.t.it "実行ディレクトリがなければ復旧処理を開始しない"; {
    z.governor.daemon._recover ""
    z.t.expect.status.is.false
  }

  z.t.it "異常終了した任期を一度だけ解放する"; {
    local dir=$(mktemp -d /tmp/zgov-recovery.XXXXXXXX)
    [[ -d $dir ]] || return 1
    local count=0
    {
      zmodload zsh/system
      : > "$dir/governor@default.start"
      : > "$dir/governor@default.ready"
      z.t.mock name=z.governor.adapter._release behavior='(( ++count )); return 0'
      z.daemon.broker._recover "$dir"
      z.daemon.broker._recover "$dir"
      z.t.expect "$count" 1
    } always {
      rm -f -- "$dir/governor@default.start" "$dir/governor@default.ready" "$dir/governor@default.failed"
      rmdir "$dir"
    }
  }
}

source ${z_main}

z.t.describe "z.governor.daemon._recover"; {
  z.t.it "実行ディレクトリがなければ復旧処理を開始しない"; {
    z.governor.daemon._recover ""
    z.t.expect.status.is.false
  }

  z.t.it "測定許可を取り消して資源制限を解放する"; {
    local dir=/tmp/z_t/recovery count=0
    z.dir.make path="$dir"
    z.file.write path="$dir/bench.ready" content=123
    z.t.mock name=z.governor.adapter._release behavior='(( ++count )); return 0'
    z.governor.daemon._recover "$dir" default
    z.t.expect "$count" 1
    z.file.not.exists "$dir/bench.ready"
    z.t.expect.status.is.true
  }
}

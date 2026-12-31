source ${z_main}

z.t.describe "z.governor.bench._pid"; {
  z.t.it "記録した起動時刻と一致する間だけ測定のPIDを返す"; {
    local dir=/tmp/z_t/measurement
    z.dir.make path="$dir"
    z.process.started pid=$$
    z.file.write path="$dir/bench.pid" content="$$ $REPLY"$'\n'
    z.governor.bench._pid "$dir"
    z.t.expect.reply "$$"
    z.file.write path="$dir/bench.pid" content="$$ stale"$'\n'
    z.governor.bench._pid "$dir"
    z.t.expect.status.is.false
  }
}

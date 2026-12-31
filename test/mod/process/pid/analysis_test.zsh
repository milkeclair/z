source ${z_main}

z.t.describe "z.process.pid.list"; {
  z.t.it "プロセス情報を所定の形式で返す"; {
    z.process.pid.list
    local -a pids=("${REPLY[@]}")
    z.arr.includes target=$$ "${pids[@]}"
    z.t.expect.status.is.true
    z.process.pid.list pid=$$
    z.t.expect.reply "$$"
  }
}

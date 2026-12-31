source ${z_main}

z.t.describe "z.daemon.is._key"; {
  z.t.it "名前とscopeの間にだけ区切りを許す"; {
    z.daemon.is._key worker@my-project
    z.t.expect.status.is.true
    z.daemon.is._key worker@a@b
    z.t.expect.status.is.false
    z.daemon.is._key worker@../path
    z.t.expect.status.is.false
  }
}

z.t.describe "z.daemon.is._ready"; {
  z.t.it "別のPIDの準備完了通知を使わず、呼び出し元の値を保つ"; {
    z.dir.make path=/tmp/z_t
    z.file.write path=/tmp/z_t/trial.ready content=123
    REPLY=before
    z.daemon.is._ready /tmp/z_t/trial 456
    local result=$? saved=$REPLY
    z.t.expect "$result" 1
    z.t.expect "$saved" before
  }
}

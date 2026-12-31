source ${z_main}

z.t.describe "z.daemon.broker._request"; {
  z.t.it "接続の一時失敗後も停止要求は一度だけ送る"; {
    local attempts=0 writes=0
    z.t.mock name=z.socket.unix.connect behavior='
      (( ++attempts == 1 )) && return 1
      REPLY=15
      return 0
    '
    z.t.mock name=z.socket.write behavior='(( ++writes )); return 0'
    z.t.mock name=z.daemon.broker._read behavior='REPLY=stopped; return 0'
    z.t.mock name=z.socket.close behavior=':'
    z.daemon.broker._request /tmp/z_t "stop example@default"
    z.t.expect.reply stopped
    z.t.expect "$attempts" 2
    z.t.expect "$writes" 1
  }

  z.t.it "送信後の応答失敗では要求を繰り返さない"; {
    local writes=0
    z.t.mock name=z.socket.unix.connect behavior='REPLY=15; return 0'
    z.t.mock name=z.socket.write behavior='(( ++writes )); return 0'
    z.t.mock name=z.daemon.broker._read behavior='return 1'
    z.t.mock name=z.socket.close behavior=':'
    z.daemon.broker._request /tmp/z_t "stop example@default"
    z.t.expect.status.is.false
    z.t.expect "$writes" 1
  }
}

source ${z_main}

z.t.describe "z.socket.unix"; {
  z.t.it "Unixソケットで改行とNULを含むデータを送りEOFを検出する"; {
    local dir=$(mktemp -d /tmp/zsock.XXXXXXXX)
    [[ -n $dir ]] || return 1
    local listener client peer
    {
      z.socket.unix.listen path="$dir/s" || return 1
      listener=$REPLY
      z.socket.unix.connect path="$dir/s" || return 1
      client=$REPLY
      z.socket.select timeout=100 "$listener" || return 1
      z.socket.unix.accept fd=$listener || return 1
      peer=$REPLY

      z.socket.select timeout=0 $peer
      z.t.expect.status.is.false
      z.socket.write fd=$client content=$'あ=\x00b\nc'
      z.t.expect.reply 8
      z.socket.select timeout=100 $peer
      z.t.expect.reply "$peer"
      z.socket.read fd=$peer timeout=1
      [[ $REPLY == $'あ=\x00b\nc' ]]
      z.t.expect.status.is.true
      z.socket.close fd=$client
      client=""
      z.socket.read fd=$peer timeout=1
      local eof=$?
      z.t.expect "$eof" 5
    } always {
      local fd=""
      for fd in $client $peer $listener; do z.socket.close fd=$fd; done
      rm -f "$dir/s"
      rmdir "$dir"
    }
  }

  z.t.it "相対パスを拒否する"; {
    z.socket.unix.listen path=relative.sock
    z.t.expect.status.is.false
  }
}

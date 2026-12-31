source ${z_main}

z.t.describe "z.socket.tcp"; {
  z.t.it "TCP接続でデータを往復させる"; {
    local listener="" client="" peer="" port=""
    {
      repeat 20; do
        port=$(( 49152 + RANDOM % 16384 ))
        if z.socket.tcp.listen port=$port 2>/dev/null; then
          listener=$REPLY
          break
        fi
      done
      [[ -n $listener ]] || return 1
      z.socket.tcp.connect host=127.0.0.1 port=$port || return 1
      client=$REPLY
      z.socket.select timeout=100 "$listener" || return 1
      z.socket.tcp.accept fd=$listener || return 1
      peer=$REPLY
      z.socket.tcp.peer fd=$peer || return 1
      z.t.expect.reply.is.not.null
      z.socket.write fd=$client content=hello
      z.socket.read fd=$peer to=$peer timeout=1
      z.socket.read fd=$client timeout=1
      z.t.expect.reply hello
    } always {
      local fd=""
      for fd in $peer $client $listener; do z.socket.close fd=$fd; done
    }
  }

  z.t.it "範囲外のポートを拒否する"; {
    z.socket.tcp.listen port=65536
    z.t.expect.status.is.false
  }
}

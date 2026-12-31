source ${z_main}

z.t.describe "z.socket.is._fd"; {
  z.t.it "標準入出力と数値以外の指定を拒否する"; {
    z.socket.is._fd 2
    z.t.expect.status.is.false
    z.socket.is._fd 3
    z.t.expect.status.is.true
    z.socket.is._fd 3x
    z.t.expect.status.is.false
  }
}

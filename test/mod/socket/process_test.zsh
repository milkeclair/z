source ${z_main}

z.t.describe "z.socket.close"; {
  z.t.it "標準出力を閉じない"; {
    z.socket.close fd=1
    z.t.expect.status.is.false
  }
}

z.t.describe "z.socket.read"; {
  z.t.it "無効な待機時間を拒否する"; {
    z.socket.read fd=11 timeout=-1
    z.t.expect.status.is.false
  }
}

z.t.describe "z.socket.write"; {
  z.t.it "FDがなければ送信しない"; {
    z.socket.write content=hello
    z.t.expect.status.is.false
  }
}

source ${z_main}

z.t.describe "z.wtproxy.docker.image._ids"; {
  z.t.context "compose projectに紐づくimageがある場合"; {
    z.t.it "重複を除いたimage IDを返す"; {
      z.t.mock name="docker" behavior='
        z.io image_a
        z.io image_a
        z.io image_b
      '

      z.wtproxy.docker.image._ids project_feat

      z.t.expect.reply.is.arr image_a image_b
    }
  }

  z.t.context "docker image lsに失敗した場合"; {
    z.t.it "失敗を返す"; {
      z.t.mock name="docker" behavior="return 1"

      z.wtproxy.docker.image._ids project_feat

      z.t.expect.status.is.false
    }
  }
}

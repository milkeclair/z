source ${z_main}

z.t.describe "z.wtproxy.docker._prune"; {
  z.t.context "compose project名を指定した場合"; {
    z.t.it "imageとvolumeを削除する"; {
      z.t.mock name="z.wtproxy.docker.image._ids" behavior="REPLY=(\"image_a\" \"image_b\")"
      z.t.mock name="z.wtproxy.docker.volume._names" behavior="REPLY=volume_a"
      z.t.mock name="z.wtproxy.docker.image._remove" behavior=":"
      z.t.mock name="z.wtproxy.docker.volume._remove" behavior=":"

      z.wtproxy.docker._prune project_feat

      z.t.expect.status.is.true skip_unmock=true
      z.t.mock.result name="z.wtproxy.docker.image._remove"
      z.t.expect.reply.is.arr image_a image_b skip_unmock=true
      z.t.mock.result name="z.wtproxy.docker.volume._remove"
      z.t.expect.reply volume_a
    }

    z.t.it "image一覧の取得に失敗した場合は削除しない"; {
      z.t.mock name="z.wtproxy.docker.image._ids" behavior="return 1"
      z.t.mock name="z.wtproxy.docker.volume._names" behavior="REPLY=volume_a"
      z.t.mock name="z.wtproxy.docker.image._remove" behavior=":"
      z.t.mock name="z.wtproxy.docker.volume._remove" behavior=":"

      z.wtproxy.docker._prune project_feat

      z.t.expect.status.is.false skip_unmock=true
      z.t.mock.result name="z.wtproxy.docker.volume._names"
      z.t.expect.reply.is.arr
      z.t.mock.result name="z.wtproxy.docker.image._remove"
      z.t.expect.reply.is.arr
      z.t.mock.result name="z.wtproxy.docker.volume._remove"
      z.t.expect.reply.is.arr
    }

    z.t.it "volume一覧の取得に失敗した場合は削除しない"; {
      z.t.mock name="z.wtproxy.docker.image._ids" behavior="REPLY=image_a"
      z.t.mock name="z.wtproxy.docker.volume._names" behavior="return 1"
      z.t.mock name="z.wtproxy.docker.image._remove" behavior=":"
      z.t.mock name="z.wtproxy.docker.volume._remove" behavior=":"

      z.wtproxy.docker._prune project_feat

      z.t.expect.status.is.false skip_unmock=true
      z.t.mock.result name="z.wtproxy.docker.image._remove"
      z.t.expect.reply.is.arr
      z.t.mock.result name="z.wtproxy.docker.volume._remove"
      z.t.expect.reply.is.arr
    }
  }
}

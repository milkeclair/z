source ${z_main}

z.t.describe "z.wtproxy.proxy.is._running"; {
  z.t.it "同じプロジェクトのworktreeはデーモンを共有する"; {
    z.t.mock name="z.wtproxy.config.file._default_project" behavior="REPLY=sample"
    z.t.mock name="z.daemon.is.running" behavior='[[ "$*" == "name=wtproxy scope=sample" ]]; return $?'

    z.wtproxy.proxy.is._running

    z.t.expect.status.is.true
  }

  z.t.it "プロジェクトの特定に失敗した場合は失敗を返す"; {
    z.t.mock name="z.wtproxy.config.file._default_project" behavior="return 1"
    z.wtproxy.proxy.is._running
    z.t.expect.status.is.false
  }
}

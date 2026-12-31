source ${z_main}

z.t.describe "z.daemon.broker._dispatch"; {
  z.t.it "起動元が消えても期限までは別の起動を許さず、期限切れなら再予約できる"; {
    local Z_DAEMON_DIR=$(mktemp -d /tmp/zdm.XXXXXXXX)
    local file=$Z_DAEMON_DIR/demo@default
    {
      z.daemon.broker._dispatch "$Z_DAEMON_DIR" "reserve demo@default"
      z.t.expect.reply reserved
      z.daemon.broker._dispatch "$Z_DAEMON_DIR" "reserve demo@default"
      z.t.expect.reply starting
      z.daemon.status name=demo >/dev/null
      z.t.expect.reply starting
      z.file.write path="$file.reserve" content=1
      z.daemon.broker._dispatch "$Z_DAEMON_DIR" "reserve demo@default"
      z.t.expect.reply reserved
    } always {
      z.dir.remove path="$Z_DAEMON_DIR"
    }
  }

  z.t.it "停止要求後は新しい参加を止め、準備完了通知で上書きしない"; {
    local Z_DAEMON_DIR=$(mktemp -d /tmp/zdm.XXXXXXXX)
    local file=$Z_DAEMON_DIR/demo@default
    {
      z.file.write path="$file.stopping" content=123
      z.file.write path="$file.ready" content=123
      z.t.mock name=z.daemon._identify behavior='REPLY=123; return 0'
      z.daemon.status name=demo >/dev/null
      z.t.expect.reply stopping skip_unmock=true
      z.daemon.pid name=demo
      z.t.expect.status.is.false skip_unmock=true
      z.daemon.broker._dispatch "$Z_DAEMON_DIR" "ready demo@default"
      z.t.expect.reply stopping
    } always {
      z.dir.remove path="$Z_DAEMON_DIR"
    }
  }
}

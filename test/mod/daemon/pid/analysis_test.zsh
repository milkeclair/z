source ${z_main}

z.t.describe "z.daemon.pid.list"; {
  z.t.it "管理プロセスとインスタンスを含め、無関係のPIDファイルは除く"; {
    local Z_DAEMON_DIR=$(mktemp -d /tmp/zdm.XXXXXXXX)
    [[ -d $Z_DAEMON_DIR ]] || return 1
    {
      touch "$Z_DAEMON_DIR"/{example@default,other}.pid
      z.t.mock name=z.daemon._identify behavior='
        case $1:t in
          broker) REPLY=123 ;;
          example@default) REPLY=124 ;;
          *) REPLY=125 ;;
        esac
        return 0
      '
      z.daemon.pid.list
      z.t.expect.reply.is.arr 123 124
    } always {
      rm -f -- "$Z_DAEMON_DIR"/{example@default,other}.pid
      rmdir "$Z_DAEMON_DIR"
    }
  }
}

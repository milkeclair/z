source ${z_main}

z.t.describe "z.process.scope.create"; {
  z.t.it "親の所属を変えずにサブシェル自身を起点とする"; {
    zmodload zsh/system
    local outcome=$(
      function z.process.scope.systemd._call() {
        [[ "$*" == *" PIDs au 1 $sysparams[pid] Slice s app.slice 0" ]]
      }
      function z.process.scope.systemd._await() {
        [[ $1 == z-shell-$sysparams[pid].scope ]]
      }
      z.process.scope.create || exit 1
      [[ $Z_PROCESS_SCOPE_PID == $sysparams[pid] && $REPLY == $sysparams[pid] ]] && print ok
    )
    z.t.expect "$outcome" ok
  }
}

z.t.describe "z.process.scope.join"; {
  z.t.it "無効なPIDを拒否する"; {
    z.process.scope.join pid=0 2>/dev/null
    z.t.expect.status.is.false
  }
}

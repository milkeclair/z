source ${z_main}

z.t.describe "z.governor.adapter.taskpolicy._limit"; {
  z.t.it "生存中のプロセス情報が欠けたときに復旧用の記録を保持する"; {
    local zgov_dir=$(mktemp -d /tmp/zgov-mac.XXXXXXXX)
    [[ -d $zgov_dir ]] || return 1
    local -A zgov_members zgov_stamp
    {
      z.t.mock name=z.process.started behavior="return 1"
      print "$$ true Wed Dec 30 13:14:15 2026" > "$zgov_dir/throttled.$$"
      z.governor.adapter.taskpolicy._limit $$ 0
      local result=$?
      z.t.expect "$result" 1
      z.t.expect "$(<"$zgov_dir/throttled.$$")" "$$ true Wed Dec 30 13:14:15 2026"
    } always {
      rm -f -- "$zgov_dir/throttled.$$"
      rmdir "$zgov_dir"
    }
  }

  z.t.it "開始時刻が変わったPIDは操作対象から外す"; {
    local zgov_dir=$(mktemp -d /tmp/zgov-mac.XXXXXXXX)
    [[ -d $zgov_dir ]] || return 1
    local -A zgov_members zgov_stamp=(123 "Wed Dec 30 13:14:16 2026")
    {
      print '123 true Wed Dec 30 13:14:15 2026' > "$zgov_dir/throttled.123"
      z.governor.adapter.taskpolicy._limit 123 0
      z.t.expect.status.is.true
      [[ ! -e $zgov_dir/throttled.123 ]]
      z.t.expect.status.is.true
    } always {
      rm -f -- "$zgov_dir/throttled.123"
      rmdir "$zgov_dir"
    }
  }
}

z.t.describe "z.governor.adapter.taskpolicy._release"; {
  if [[ $OSTYPE == darwin* ]]; then
    z.t.it "外部指定を維持して制限中に生まれた子と親だけを復元する"; {
      local output=$(command zsh -f "$Z_ROOT/test/mod/governor/adapter/taskpolicy/lifecycle.zsh")
      z.t.expect "${output##*$'\n'}" pass
    }
  fi
}

z.t.describe "z.governor.adapter.taskpolicy._observe"; {
  z.t.it "起点の子孫だけを合計し、開始時刻が違うPIDを除外する"; {
    local zgov_dir=$(mktemp -d /tmp/zgov-mac.XXXXXXXX)
    [[ -d $zgov_dir ]] || return 1
    local -A zgov_time zgov_members zgov_stamp zgov_rss zgov_priority zgov_parent
    {
      print 'Wed Dec 30 13:14:15 2026    ' > "$zgov_dir/shell.100"
      print 'Wed Dec 30 13:00:00 2026' > "$zgov_dir/shell.200"
      z.t.mock name=ps behavior='
        print -l -- " 100 1 0:05.00 100 31 Wed Dec 30 13:14:15 2026    " \
          " 101 100 0:01.00 200 31 Wed Dec 30 13:15:15 2026" \
          " 102 101 0:02.00 400 31 Wed Dec 30 13:15:18 2026" \
          " 200 1 0:06.00 500 31 Wed Dec 30 13:30:15 2026"
      '
      z.governor.adapter.taskpolicy._observe
      z.t.expect "$zgov_time[100]" 8000000
      z.t.expect "$zgov_rss[100]" 716800
      z.t.expect.is.null "$zgov_time[200]"
    } always {
      rm -f -- "$zgov_dir/shell.100" "$zgov_dir/shell.200"
      rmdir "$zgov_dir"
    }
  }

  z.t.it "psの取得中に参加したシェルを次の観測まで残す"; {
    local zgov_dir=$(mktemp -d /tmp/zgov-mac.XXXXXXXX)
    [[ -d $zgov_dir ]] || return 1
    local -A zgov_time zgov_members zgov_stamp zgov_rss zgov_priority zgov_parent
    {
      z.t.mock name=ps behavior='
        print "Wed Dec 30 13:14:15 2026" > "$zgov_dir/shell.100"
        print " 200 1 0:01.00 100 31 Wed Dec 30 13:14:10 2026"
      '
      z.governor.adapter.taskpolicy._observe
      [[ -s $zgov_dir/shell.100 ]]
      z.t.expect.status.is.true
    } always {
      rm -f -- "$zgov_dir/shell.100"
      rmdir "$zgov_dir"
    }
  }
}

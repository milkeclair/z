source ${z_main}

z.t.describe "z.governor.adapter.taskpolicy._limit"; {
  z.t.it "生存中のプロセス情報が欠けたときに復旧用の記録を保持する"; {
    local zgov_dir=$(mktemp -d /tmp/zgov-mac.XXXXXXXX)
    [[ -d $zgov_dir ]] || return 1
    local -A zgov_members zgov_stamp
    {
      z.t.mock name=z.process.started behavior="return 1"
      print "$$ Wed Dec 30 13:14:15 2026" > "$zgov_dir/throttled.$$"
      z.governor.adapter.taskpolicy._limit $$ 0
      local result=$?
      z.t.expect "$result" 1
      z.t.expect "$(<"$zgov_dir/throttled.$$")" "$$ Wed Dec 30 13:14:15 2026"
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
      print '123 Wed Dec 30 13:14:15 2026' > "$zgov_dir/throttled.123"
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
    z.t.it "制限中に生まれた子を親の終了時に復元する"; {
      local output=$(command zsh -f "$Z_ROOT/test/mod/governor/adapter/taskpolicy/lifecycle.zsh")
      z.t.expect "${output##*$'\n'}" pass
    }
  fi
}

z.t.describe "z.governor.adapter.taskpolicy._observe"; {
  z.t.it "起点の子孫だけを合計し、開始時刻が違うPIDを除外する"; {
    local zgov_dir=$(mktemp -d /tmp/zgov-mac.XXXXXXXX)
    [[ -d $zgov_dir ]] || return 1
    local -A zgov_time zgov_members zgov_stamp zgov_rss zgov_ticks zgov_share
    {
      print 'Wed Dec 30 13:14:15 2026    ' > "$zgov_dir/shell.100"
      print 'Wed Dec 30 13:00:00 2026' > "$zgov_dir/shell.200"
      z.t.mock name=ps behavior='
        print -l -- " 100 1 0:05.00 100 Wed Dec 30 13:14:15 2026    " \
          " 101 100 0:01.00 200 Wed Dec 30 13:15:15 2026" \
          " 102 101 0:02.00 400 Wed Dec 30 13:15:18 2026" \
          " 200 1 0:06.00 500 Wed Dec 30 13:30:15 2026"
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
    local -A zgov_time zgov_members zgov_stamp zgov_rss zgov_ticks zgov_share
    {
      print "Wed Dec 30 13:14:10 2026" > "$zgov_dir/shell.200"
      z.t.mock name=ps behavior='
        print "Wed Dec 30 13:14:15 2026" > "$zgov_dir/shell.100"
        print " 200 1 0:01.00 100 Wed Dec 30 13:14:10 2026"
      '
      z.governor.adapter.taskpolicy._observe
      [[ -s $zgov_dir/shell.100 ]]
      z.t.expect.status.is.true
    } always {
      rm -f -- "$zgov_dir/shell.100" "$zgov_dir/shell.200"
      rmdir "$zgov_dir"
    }
  }

  z.t.it "終了した子の累積時間を新しい子の使用量から引かない"; {
    local zgov_dir=$(mktemp -d /tmp/zgov-mac.XXXXXXXX)
    local -A zgov_time zgov_members zgov_stamp zgov_rss zgov_ticks zgov_share
    {
      print 'root' > "$zgov_dir/shell.100"
      zmodload zsh/datetime
      local OSTYPE=darwin zgov_cpus=4 zgov_memory=10000000 Z_GOVERNOR_CPU=90 Z_GOVERNOR_MEMORY=90
      local zgov_last=$(( EPOCHREALTIME - 1 )) zgov_pressure=0 zgov_turn=0
      local -A zgov_pct zgov_hot zgov_cold zgov_weight
      local -a zgov_queue
      local sample=first
      z.t.mock name=ps behavior='
        print "100 1 0:00.00 100 root"
        if z.is.eq "$sample" first; then
          print "101 100 0:10.00 100 old"
        else
          print "102 100 0:01.00 100 new"
        fi
      '
      z.governor.observe._tick
      local previous=$zgov_time[100]
      sample=second
      z.governor.observe._tick
      z.t.expect "$(( zgov_time[100] - previous ))" 1000000
    } always {
      z.dir.remove path="$zgov_dir"
    }
  }
}

source ${z_main}

z.t.describe "z.governor.adapter.taskpolicy._observe"; {
  z.t.it "起点の子孫だけを合計し、開始時刻が違うPIDを除外する"; {
    local zgov_dir=$(mktemp -d /tmp/zgov-mac.XXXXXXXX)
    [[ -d $zgov_dir ]] || return 1
    local -A zgov_time zgov_members zgov_stamp zgov_rss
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
}

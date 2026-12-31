source ${z_main}

z.t.describe "z.governor.adapter.systemd._observe"; {
  z.t.it "終了済みのscopeを除き、メモリ制限とPSIは前回からの増加だけを扱う"; {
    local zgov_group=/tmp/z_t/cgroup
    local -A zgov_time zgov_rss zgov_counters
    local zgov_stalled
    local dir=$zgov_group/z-shell-123.scope
    z.dir.make path="$dir"
    z.file.write path="$dir/cgroup.events" content=$'populated 0\n'
    z.file.write path="$dir/cpu.stat" content=$'usage_usec 200\n'
    z.file.write path="$dir/memory.current" content=$'1024\n'
    z.file.write path="$zgov_group/memory.events" content=$'low 0\nhigh 4\n'
    z.file.write path="$zgov_group/cpu.pressure" content=$'some avg10=0.00 avg60=0.00 avg300=0.00 total=8\n'
    z.governor.adapter.systemd._observe
    z.t.expect.is.null "$zgov_time[123]"
    z.t.expect "$zgov_stalled" 0
    z.file.write path="$dir/cgroup.events" content=$'populated 1\n'
    z.file.write path="$zgov_group/memory.events" content=$'high 5\n'
    z.governor.adapter.systemd._observe
    z.t.expect "$zgov_stalled" 1
    z.t.expect "$zgov_time[123]" 200
    z.t.expect "$zgov_rss[123]" 1024
    z.governor.adapter.systemd._observe
    z.t.expect "$zgov_stalled" 0
    z.file.write path="$zgov_group/cpu.pressure" content=$'some avg10=0.00 avg60=0.00 avg300=0.00 total=12\n'
    z.governor.adapter.systemd._observe
    z.t.expect "$zgov_stalled" 1
  }
}

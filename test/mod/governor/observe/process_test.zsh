source ${z_main}

z.t.describe "z.governor.observe._tick"; {
  z.t.it "共有上限が低く待ちが生じたとき、上限まで使用している処理を軽負荷と判定しない"; {
    zmodload zsh/datetime
    local OSTYPE=linux-gnu zgov_cpus=2 zgov_memory=10000 Z_GOVERNOR_CPU=10 Z_GOVERNOR_MEMORY=80
    local -A zgov_time=(11 1) zgov_rss zgov_pct zgov_share zgov_hot zgov_cold
    local -a zgov_queue
    local zgov_pressure=0 zgov_stalled=1 zgov_last=$(( EPOCHREALTIME - 1 ))
    z.t.mock name=z.governor.adapter._observe behavior='zgov_time[11]=190001; zgov_rss[11]=100; return 0'
    z.governor.observe._tick
    z.t.expect "$zgov_hot[11]" 1
    z.t.expect "$zgov_pressure" 1
  }
}

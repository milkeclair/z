# macOSのプロセス開始時刻、親PID、外部からの背景化フラグを一括取得する
#
# $@: PIDの一覧
# REPLY: PID、開始時刻、親PID、背景化フラグを並べた行の配列
# return: 0|1
#
# example:
#  z.governor.adapter.taskpolicy._snapshot 123
#  # REPLYの例: ("123 1798687374.294600 100 0")
z.governor.adapter.taskpolicy._snapshot() {
  local rows
  rows=$(/usr/bin/osascript -l JavaScript - "$@" <<'JXA'
ObjC.import('Foundation')
ObjC.bindFunction('proc_pidinfo', ['int', ['int', 'int', 'uint64', 'void *', 'int']])

function run(pids) {
  // proc_bsdinfo のサイズとPIDを照合し、異なるレイアウトでは操作しない。
  const size = 136
  const info = $.NSMutableData.dataWithLength(size)
  const rows = []
  for (const pid of pids) {
    if ($.proc_pidinfo(Number(pid), 3, 0, info.mutableBytes, size) !== size) continue
    const b = info.bytes
    const word = i => (b[i] | b[i+1] << 8 | b[i+2] << 16 | b[i+3] << 24) >>> 0
    if (word(12) !== Number(pid) || !word(120) || word(128) >= 1000000) continue
    const started = word(120) + '.' + word(128)
    const external = (word(0) & 0x10000) !== 0 // PROC_FLAG_EXT_DARWINBG
    rows.push([pid, started, word(16), Number(external)].join(' '))
  }
  return rows.join('\n')
}
JXA
  ) || return 1
  REPLY=("${(@f)rows}")
}

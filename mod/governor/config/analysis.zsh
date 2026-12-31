# 任期ごとの設定を検証する
#
# $cpu_per: 全CPUに対する割合（1～100）
# $memory_per: メモリ容量に対する割合（1～100）
# REPLY: CPUとメモリの割合
# return: 0|1
#
# example:
#  z.governor.config._parse cpu_per=50 memory_per=40
#  # REPLY: (50 40)
z.governor.config._parse() {
  z.arg.named cpu_per "$@" && local cpu=$REPLY
  z.arg.named memory_per "$@" && local memory=$REPLY
  if ! z.int.is.eq $# 2 ||
     ! z.int.is.between "$cpu" min=1 max=100 signed=false ||
     ! z.int.is.between "$memory" min=1 max=100 signed=false ||
     z.int.is.gt ${#cpu} 3 || z.int.is.gt ${#memory} 3; then
    z.io.error "cpu_per and memory_per must both be between 1 and 100"
    return 1
  fi
  REPLY=($((10#$cpu)) $((10#$memory)))
}

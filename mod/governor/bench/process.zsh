# 受付順に先行する測定の終了を待つ
#
# $1: 実行ディレクトリ
# REPLY: 自分の待機ファイル
# return: 0|1
#
# example:
#  z.governor.bench._wait /tmp/example
#  # 先行処理の終了後のREPLYの例: /tmp/example/bench.wait.3
z.governor.bench._wait() {
  local dir=$1 gate ticket held prior previous
  local -a ahead
  : >> "$dir/bench.order" || return 1
  zsystem flock -f gate "$dir/bench.order" || return 1
  {
    ahead=("$dir"/bench.wait.<->(Nn))
    local last=0
    if z.arg.is.present "${ahead[@]}"; then last=${ahead[-1]:e}; fi
    ticket="$dir/bench.wait.$(( last + 1 ))"
    : > "$ticket" || return 1
    zsystem flock -f held "$ticket" || return 1
  } always {
    zsystem flock -u $gate
  }
  # 待機中に終了した要求もあるため、直前だけでなく先頭から順に確認する。
  for previous in "${ahead[@]}"; do
    if zsystem flock -f prior "$previous" 2>/dev/null; then
      rm -f -- "$previous"
      zsystem flock -u $prior
    elif z.file.exists "$previous"; then
      return 1
    fi
  done
  REPLY=$ticket
}

# すべての起点に制限を反映できた時点で測定を許可する
#
# $1: 測定プロセスのPID
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.bench._acknowledge 123
#  # 成功時にbench.readyへ123を書き込む
z.governor.bench._acknowledge() {
  z.governor.regulate._apply 1 || return 1
  z.file.write path="$zgov_dir/bench.ready" content="$1"
}

# 全体を100%とした使用量と設定値を表示する
#
# REPLY: 表示内容
# return: 0|1
#
# example:
#  z.governor.status
#  # 停止時の表示: Governor     stopped
z.governor.status() {
  if ! z.daemon.is.running name=governor; then
    REPLY="Governor     stopped"
    print -r -- "$REPLY"
    return 0
  fi
  z.daemon.prepare || return 1
  local file=$REPLY/governor.stats
  local LC_ALL=C cpu memory total pid pct rss state
  local -F usage=0
  local -i bytes=0 scopes=0 heavy=0 throttled=0
  {
    read -r cpu memory total || return 1
    while read -r pid pct rss state; do
      usage=$(( usage + pct ))
      bytes=$(( bytes + rss ))
      (( ++scopes ))
      [[ $state == heavy ]] && (( ++heavy ))
      [[ $state == throttled ]] && (( ++throttled ))
    done
  } < "$file"
  (( total > 0 )) || return 1
  printf -v REPLY 'Governor     running\nCPU          %.1f%% / %s%%\nMemory       %.1f%% / %s%%\nScopes       %d\nHeavy        %d\nThrottled    %d' \
    "$usage" "$cpu" "$(( 100.0 * bytes / total ))" "$memory" "$scopes" "$heavy" "$throttled"
  print -r -- "$REPLY"
}

# 各シェルのプロジェクト名、CPU使用率、常駐メモリと状態を表示する
#
# REPLY: 表示内容
# return: 0|1
#
# example:
#  z.governor.list
#  # 表示例（データ行）: 123  z  2.50%  0.12 GiB  active
z.governor.list() {
  z.daemon.is.running name=governor || return 1
  z.daemon.prepare || return 1
  local dir=$REPLY pid pct rss state folder row
  local -a rows=()
  local LC_ALL=C
  {
    read -r row || return 1
    while read -r pid pct rss state; do
      folder="-"
      [[ -f $dir/cwd.$pid ]] && folder=$(<"$dir/cwd.$pid")
      z.governor.project._name "$folder"
      printf -v row '%s\t%s\t%s%%\t%.2f GiB\t%s' "$pid" "$REPLY" "$pct" "$(( rss / 1073741824.0 ))" "$state"
      rows+=("$row")
    done
  } < "$dir/governor.stats"
  REPLY=${(F)rows}
  print -r -- $'PID\tPROJECT\tCPU\tMEMORY\tSTATE'
  [[ -z $REPLY ]] || print -r -- "$REPLY"
}

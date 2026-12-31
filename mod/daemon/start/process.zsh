# 起動を予約して準備完了したインスタンスのPIDを取得する
#
# $1: 実行ディレクトリ
# $2: 識別子
# $3: 常駐関数
# REPLY: PID
# return: 0|1
#
# example:
#  z.daemon.start._locked /tmp/run example@default example.serve
#  # 起動時のREPLYの例: 123
z.daemon.start._locked() {
  local dir=$1 key=$2 fn=$3
  z.daemon.broker._ensure "$dir" || return 1
  local child="" op=reserve
  repeat 120; do
    z.daemon.broker._request "$dir" "$op $key" || return 1
    if z.int.is.positive "$REPLY"; then
      return 0
    fi
    case $REPLY in
      reserved)
        z.daemon._spawn "$dir" "$key" "$fn"
        child=$REPLY
        op=status
        ;;
      failed|stopping|stopped) return 1 ;;
    esac
    if z.is.not.null "$child" && ! kill -0 "$child" 2>/dev/null; then
      z.file.write path="$dir/$key.failed" content=initialization
      rm -f -- "$dir/$key.reserve"
      return 1
    fi
    sleep 0.05
  done
  if z.is.not.null "$child" && z.daemon._identify "$dir/$key" && z.is.eq "$REPLY" "$child"; then
    kill -TERM -- "$child"
  fi
  return 1
}

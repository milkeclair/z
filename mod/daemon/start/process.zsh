# 起動を予約して準備完了したインスタンスのPIDを取得する
#
# $1: 実行ディレクトリ
# $2: 識別子
# $3: 常駐関数
# $4?: 後処理関数
# REPLY: PID
# return: 0|1
#
# example:
#  z.daemon.start._locked /tmp/run example@default example.serve
#  # 起動時のREPLYの例: 123
z.daemon.start._locked() {
  local dir=$1 key=$2 fn=$3 callback=$4
  z.daemon.broker._ensure "$dir" || return 1
  # 管理プロセスの復旧巡回より先に再起動要求が届いた場合も旧世代を片付ける。
  if z.file.exists "$dir/$key.pid" && ! z.daemon._identify "$dir/$key"; then
    z.daemon._finish "$dir/$key" 1 || return 1
  fi
  local child="" op=reserve
  repeat 120; do
    z.daemon.broker._request "$dir" "$op $key" || return 1
    if z.int.is.positive "$REPLY"; then
      return 0
    fi
    case $REPLY in
      reserved)
        if z.is.not.null "$callback"; then
          z.file.write path="$dir/$key.on_stop" content="$callback" || return 1
        else
          rm -f -- "$dir/$key.on_stop"
        fi
        z.daemon._spawn "$dir" "$key" "$fn"
        child=$REPLY
        op=status
        ;;
      failed|stopping|stopped) return 1 ;;
    esac
    if z.is.not.null "$child" && ! kill -0 "$child" 2>/dev/null; then
      z.file.write path="$dir/$key.failed" content=initialization
      return 1
    fi
    sleep 0.05
  done
  if z.is.not.null "$child" && z.daemon._identify "$dir/$key" && z.is.eq "$REPLY" "$child"; then
    kill -TERM -- "$child"
  fi
  return 1
}

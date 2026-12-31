#!/usr/bin/env zsh
# 親の終了後も動き続ける子を次の観測で復元する。
[[ $OSTYPE == darwin* ]] || exit 1
unset z_mode
export Z_ROOT=${0:A:h:h:h:h:h:h}
export HOME=$(mktemp -d /tmp/zgov-pri.XXXXXXXX) || exit 1
export TMPDIR=$HOME ZDOTDIR=$HOME
local zgov_dir=$HOME
local -A zgov_members zgov_stamp zgov_time zgov_rss zgov_ticks zgov_share
local root child
cleanup() {
  local pid
  for pid in $child $root; do kill "$pid" 2>/dev/null; done
  wait
  rm -f -- "$HOME"/{shell.*,throttled.*,child,go}(N)
  rmdir "$HOME"
}
trap cleanup EXIT
source "$Z_ROOT/main.zsh" || exit 1
zsh -fc '
  until [[ -f $HOME/go ]]; do sleep 0.05; done
  sleep 30 &!
  print $! > "$HOME/child"
  exec sleep 30
' &
root=$!
z.process.started pid=$root || exit 1
z.file.write path="$HOME/shell.$root" content="$REPLY"$'\n'
priority() {
  local value=$(ps -p "$1" -o pri=)
  [[ $value == *<-> ]] || exit 1
  print $(( value ))
}
local normal=$(priority "$root")
z.governor.adapter.taskpolicy._observe || exit 1
z.governor.adapter.taskpolicy._limit "$root" 2 || exit 1
zgov_share[$root]=2
local background=$(priority "$root")
(( normal > background )) || exit 1
: > "$HOME/go"
repeat 100; do [[ -s $HOME/child ]] && break; sleep 0.05; done
child=$(<"$HOME/child") || exit 1
[[ $child == <1-> && $(priority "$child") == $background ]] || exit 1
z.governor.adapter.taskpolicy._observe || exit 1
kill -TERM "$root"
wait "$root" 2>/dev/null
z.governor.adapter.taskpolicy._observe || exit 1
print "normal=$normal inherited=$background restored=$(priority "$child")"
[[ $(priority "$child") == $normal && ! -e $HOME/throttled.$root ]] || exit 1
root=""
print pass

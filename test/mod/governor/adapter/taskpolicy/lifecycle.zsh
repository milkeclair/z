#!/usr/bin/env zsh
# macOSで実際の優先度変更と、制限中に起動した子の復元を確認する。
[[ $OSTYPE == darwin* ]] || exit 1
unset z_mode
export Z_ROOT=${0:A:h:h:h:h:h:h}
export HOME=$(mktemp -d /tmp/zgov-pri.XXXXXXXX) || exit 1
export TMPDIR=$HOME ZDOTDIR=$HOME
local zgov_dir=$HOME
local -A zgov_members zgov_stamp zgov_time zgov_rss zgov_priority zgov_parent
local root child prior
cleanup() {
  local pid
  for pid in $child $prior $root; do
    kill "$pid" 2>/dev/null
  done
  wait
  rm -f -- "$HOME"/{shell.*,throttled.*,child,prior,go}(N)
  rmdir "$HOME"
}
trap cleanup EXIT
source "$Z_ROOT/main.zsh" || exit 1
zsh -fc '
  sleep 20 &
  print $! > "$HOME/prior"
  until [[ -f $HOME/go ]]; do sleep 0.05; done
  sleep 20 &
  print $! > "$HOME/child"
  wait
' &
root=$!
repeat 100; do [[ -s $HOME/prior ]] && break; sleep 0.05; done
prior=$(<"$HOME/prior") || exit 1
taskpolicy -b -p "$prior" || exit 1
LC_ALL=C ps -p "$root" -o lstart= > "$HOME/shell.$root" || exit 1
priority() {
  local value=$(ps -p "$1" -o pri=)
  [[ $value == *<-> ]] || exit 1
  print $(( value ))
}
local normal=$(priority "$root") background=$(priority "$prior")
(( normal > background )) || exit 1
z.governor.adapter.taskpolicy._observe || exit 1
z.governor.adapter.taskpolicy._limit "$root" 2 || exit 1
[[ $(priority "$root") == $background ]] || exit 1
: > "$HOME/go"
repeat 100; do [[ -s $HOME/child ]] && break; sleep 0.05; done
child=$(<"$HOME/child") || exit 1
[[ $(priority "$child") == $background ]] || exit 1
z.governor.adapter.taskpolicy._observe || exit 1
z.governor.adapter.taskpolicy._limit "$root" 3 || exit 1
z.governor.adapter.taskpolicy._release || exit 1
print "root=$(priority "$root") prior=$(priority "$prior") child=$(priority "$child")"
[[ $(priority "$root") == $normal && $(priority "$prior") == $background &&
   $(priority "$child") == $normal && ! -e $HOME/throttled.$root ]] || exit 1
print pass

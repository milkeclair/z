#!/usr/bin/env zsh
# zsh -f test/mod/governor/lifecycle.zsh で実行する。
# systemdのユーザーマネージャーが動くLinux、またはmacOSが必要。
umask 077
export Z_ROOT=${0:A:h:h:h:h}
local tmp
tmp=$(mktemp -d /tmp/zgov.XXXXXXXX) || exit 1
[[ -d $tmp && -O $tmp && ! -L $tmp ]] || exit 1
export HOME=$tmp TMPDIR=$tmp ZDOTDIR=$tmp Z_DAEMON_DIR=$tmp/run
unset Z_PROCESS_SCOPE_PID Z_GOVERNOR_EXEMPT z_mode
source "$Z_ROOT/main.zsh" || { rmdir "$tmp"; exit 1; }

# この試験が起動したインスタンスだけを停止し、空になったsliceを片付ける。
cleanup() {
  local file slice group
  if [[ -d $Z_DAEMON_DIR ]]; then
    z.governor.dismiss || return 1
    z.daemon.pid.list || return 1
    local pid
    for pid in "${REPLY[@]}"; do
      kill -TERM "$pid" || return 1
    done
    repeat 60; do
      z.daemon.pid.list || return 1
      (( $#REPLY )) || break
      sleep 0.05
    done
    (( $#REPLY == 0 )) || return 1
    if [[ -f $Z_DAEMON_DIR/governor.slice ]]; then
      read -r slice invocation < "$Z_DAEMON_DIR/governor.slice" || return 1
      [[ $slice == zgov<->.slice ]] || return 1
      group=$(systemctl --user show "$slice" -p ControlGroup --value) || return 1
      if [[ -n $group ]]; then
        [[ $group == */$slice ]] || return 1
        grep -q '^populated 0$' "/sys/fs/cgroup$group/cgroup.events" || return 1
        systemctl --user stop "$slice" || return 1
      fi
    fi
  fi
  [[ $tmp == /tmp/zgov.???????? && -O $tmp && ! -L $tmp ]] || return 1
  rm -rf -- "$tmp"
}

trap 'cleanup || { print -ru2 -- "Cleanup failed: $tmp"; exit 1; }' EXIT
trap 'exit 1' INT TERM
print -r -- 'source "$Z_ROOT/main.zsh"' > "$tmp/.zshrc"
z.governor.init cpu_per=25 memory_per=40 || exit 1

zsh -ic 'z.daemon.is.running name=governor' </dev/null || exit 1
for mode in -c -lc; do
  zsh "$mode" '[[ $Z_PROCESS_SCOPE_PID == $$ ]]' || exit 1
done

print -r -- '[[ $Z_PROCESS_SCOPE_PID == $$ && $+functions[z.t] == 0 ]]' > "$tmp/entry.zsh"
zsh "$tmp/entry.zsh" || exit 1
zsh -fc '[[ -z $Z_PROCESS_SCOPE_PID ]]' || exit 1

# 起動と測定はサブシェルに閉じ、片付ける時点でscopeを空にしておく。
(
  z.governor.join || exit 1
  z.daemon.pid name=governor || exit 1
  first=$REPLY
  z.governor.appoint cpu_per=70 memory_per=80 || exit 1
  z.daemon.pid name=governor && [[ $first == $REPLY ]] || exit 1
  z.governor.status || exit 1
  [[ $REPLY == *" / 25%"*" / 40%"* ]] || exit 1

  zmodload zsh/system
  root=$sysparams[pid]
  [[ $Z_PROCESS_SCOPE_PID == $root ]] || exit 1
  zsh -c '[[ $Z_PROCESS_SCOPE_PID == $1 ]]' example "$root" || exit 1
  repeat 40; do
    z.governor.list >/dev/null && [[ $REPLY == "$root"$'\t'* ]] && break
    sleep 0.1
  done
  [[ $REPLY == "$root"$'\t'* ]] || exit 1

  zsh -fc '[[ $Z_PROCESS_SCOPE_PID == $1 ]]' check "$root" || exit 1
  print 'sample input' > "$tmp/input"
  z.governor.bench /bin/sh -c 'cat; echo "$1" >&2; exit 9' check 'a b' < "$tmp/input" > "$tmp/output" 2>"$tmp/err"
  [[ $? == 9 && $(<"$tmp/output") == 'sample input' && $(<"$tmp/err") == 'a b' ]] || exit 1

  parent_policy() {
    case $OSTYPE in
      darwin*) ps -p "$root" -o pri= ;;
      linux*)
        local group
        IFS= read -r group < "/proc/$root/cgroup" || return 1
        cat "/sys/fs/cgroup${group#0::}/cpu.max" "/sys/fs/cgroup${group#0::}/cpu.weight"
        ;;
    esac
  }
  before=$(parent_policy) || exit 1
  measured() {
    [[ $(parent_policy) == "$before" ]] || return 1
    [[ $1 == 'a b' && $Z_PROCESS_SCOPE_PID != $root ]] || return 1
    return 7
  }
  z.governor.bench measured 'a b'
  [[ $? == 7 && $Z_PROCESS_SCOPE_PID == $root ]] || exit 1
  z.governor.dismiss || exit 1
  z.governor.status && [[ $REPLY == *stopped ]] || exit 1
  z.governor.appoint cpu_per=35 memory_per=50 || exit 1
  z.governor.status && [[ $REPLY == *" / 35%"*" / 50%"* ]] || exit 1
  z.governor.dismiss || exit 1
) || exit 1
print pass

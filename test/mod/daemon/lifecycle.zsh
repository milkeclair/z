#!/usr/bin/env zsh
set -e
umask 077
d=$(mktemp -d /tmp/zdm.XXXXXXXX)
export Z_DAEMON_DIR=$d/run
export SOURCE_ROOT=$Z_ROOT
export Z_ROOT=$d
cat > "$d/main.zsh" <<'EOF'
Z_ROOT=$SOURCE_ROOT source "$SOURCE_ROOT/main.zsh"
z_root=$Z_ROOT
example.finish() { z.daemon.pid.list || return 1; print "$2" >> "$1/finished"; }
example.fail() { return 1; }
example.serve() {
  print -r -- "$PWD $DEMO" >> "$Z_DAEMON_DIR/started"
  z.daemon.ready || return 1
  z.daemon.pid.list || return 1
  z.arr.includes target=$$ "${REPLY[@]}" || return 1
  : > "$Z_DAEMON_DIR/listed"
  repeat 300; do z.daemon.maintain || return 1; sleep 0.1; done
}
EOF
source "$d/main.zsh"
z_root=$d
function cleanup {
  set +e
  local f key
  for f in "$d"/run/*.pid(N); do
    if z.daemon._identify "$f:r"; then kill -TERM "$REPLY"; fi
  done
  repeat 40; do
    local active=0
    for f in "$d"/run/*.pid(N); do
      if z.daemon._identify "$f:r"; then active=1; fi
    done
    (( active )) || break
    sleep 0.05
  done
  for f in "$d"/run/*.log(N); do tail -8 "$f"; done
  if [[ $d == /tmp/zdm.???????? && -O $d && ! -L $d ]]; then
    rm -f -- "$d"/run/*(N) "$d/main.zsh"
    rmdir "$d/run" "$d"
  fi
}
trap cleanup EXIT
if z.daemon.start name=trial command=example.fail; then exit 1; fi
z.daemon.status name=trial >/dev/null
[[ $REPLY == failed ]] || exit 1
export DEMO=case1
(z.daemon.start name=trial command=example.serve on_stop=example.finish) &
one=$!
(z.daemon.start name=trial command=example.serve on_stop=example.finish) &
two=$!
wait $one
wait $two
repeat 100; do [[ -f $d/run/listed ]] && break; sleep 0.02; done
[[ -f $d/run/listed ]] || exit 1
[[ $(<"$d/run/started") == "$PWD case1" ]]
z.daemon.pid name=trial
old=$REPLY
z.daemon.runtime name=trial && [[ $REPLY == "$Z_DAEMON_DIR" ]] || exit 1
z.daemon._identify "$d/run/broker"
broker=$REPLY
rm -f -- "$d/run/control.sock"
repeat 40; do [[ -S $d/run/control.sock ]] && break; sleep 0.05; done
[[ -S $d/run/control.sock ]] || exit 1
z.daemon.broker._request "$d/run" "status trial@default"
[[ $REPLY == $old ]] || exit 1
kill -KILL $broker
repeat 100; do
  if z.daemon._identify "$d/run/broker" && [[ $REPLY != $broker ]]; then break; fi
  sleep 0.05
done
z.daemon._identify "$d/run/broker" && [[ $REPLY != $broker ]] || exit 1
sleep 0.2
z.daemon.start name=trial command=example.serve on_stop=example.finish
[[ $REPLY == $old ]]
z.daemon.list >/dev/null
z.daemon.stop name=trial
z.daemon.status name=trial >/dev/null
[[ $REPLY == stopped ]]
if z.daemon.runtime name=trial; then exit 1; fi
[[ $(<"$d/run/finished") == default ]] || exit 1
z.daemon.start name=trial command=example.serve on_stop=example.finish
kill -KILL "$REPLY"
repeat 100; do
  [[ $(<"$d/run/finished") == $'default\ndefault' ]] && break
  sleep 0.05
done
[[ $(<"$d/run/finished") == $'default\ndefault' ]] || exit 1
z.daemon.status name=trial >/dev/null
[[ $REPLY == failed ]] || exit 1
z.daemon._identify "$d/run/broker" || exit 1
echo pass

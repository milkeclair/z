source ${z_main}

z.t.describe "z.governor.init"; {
  z.t.it "既存設定を残し、任命設定だけ更新する"; {
    local dir=$(mktemp -d /tmp/z-init.XXXXXXXX)
    [[ -d $dir ]] || return 1
    {
      local ZDOTDIR=$dir
      print -r -- 'export EXAMPLE=ok' > "$dir/.zshenv"
      print -r -- 'source "$Z_ROOT/main.zsh"' > "$dir/.zshrc"
      z.governor.init cpu_per=50 memory_per=40
      z.governor.init cpu_per=70 memory_per=30
      z.t.expect "$(wc -l < "$dir/.zshenv" | tr -d ' ')" 2
      z.t.expect "$(wc -l < "$dir/.zshrc" | tr -d ' ')" 2
      z.t.expect.includes "$(<"$dir/.zshrc")" 'cpu_per=70 memory_per=30'
      local output=$(ZDOTDIR=$dir Z_DAEMON_DIR=$dir/inactive zsh -c 'print "$EXAMPLE"')
      z.t.expect "$output" ok
    } always {
      rm -f -- "$dir/.zshenv" "$dir/.zshrc"
      rmdir "$dir"
    }
  }
}

z.t.describe "z.governor.appoint"; {
  z.t.it "任命済みなら設定を変更せず現在のシェルを参加させる"; {
    z.t.mock name=z.daemon.is.running behavior='return 0'
    z.t.mock name=z.daemon.start behavior='return 1'
    z.t.mock name=z.governor.join behavior='REPLY=joined'
    z.governor.appoint cpu_per=40 memory_per=50
    z.t.expect.reply joined
  }
}

z.t.describe "z.governor.bench"; {
  z.t.it "未任命の場合にも引数と関数の終了コードを返す"; {
    local marker=before
    function example_bench { marker=changed; [[ $1 == 'a b' ]] && return 7; }
    z.t.mock name=z.daemon.is.running behavior='return 1'
    z.governor.bench example_bench 'a b'
    local result=$?
    unfunction example_bench
    z.t.expect "$result" 7
    z.t.expect "$marker" before
  }
}

z.t.describe "z.governor.dismiss"; {
  z.t.it "制限を解除し終えるまで新しい起動予約を待たせる"; {
    local Z_DAEMON_DIR=$(mktemp -d /tmp/zgov-term.XXXXXXXX)
    [[ -d $Z_DAEMON_DIR ]] || return 1
    local reserved=false
    {
      zmodload zsh/system
      z.t.mock name=z.governor.adapter._release behavior='
        if ! (zsystem flock -t 0 -f probe "$Z_DAEMON_DIR/governor@default.start") 2>/dev/null; then
          reserved=true
        fi
      '
      z.governor.dismiss
      z.t.expect "$reserved" true
      (zsystem flock -t 0 -f probe "$Z_DAEMON_DIR/governor@default.start")
      z.t.expect.status.is.true
    } always {
      rm -f -- "$Z_DAEMON_DIR/governor@default.start"
      rmdir "$Z_DAEMON_DIR"
    }
  }
}

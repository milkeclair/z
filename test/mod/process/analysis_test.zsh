source ${z_main}

z.t.describe "z.process._selector"; {
  z.t.it "PIDとポートの先頭のゼロを除き、名前はそのまま保持する"; {
    z.process._selector pid=00123
    z.t.expect.reply.is.arr pid 123
    z.process._selector port=0080
    z.t.expect.reply.is.arr port 80
    z.process._selector "name=a b"
    z.t.expect "$REPLY[2]" "a b"
  }
}

z.t.describe "z.process._pids"; {
  z.t.context "対象の指定を検証する場合"; {
    z.t.it "空のselectorを拒否する"; {
      z.process._pids "" 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "空のPIDを拒否する"; {
      z.process._pids pid= 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "PIDの0を拒否する"; {
      z.process._pids pid=0 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "負のPIDを拒否する"; {
      z.process._pids pid=-1 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "符号付きPIDを拒否する"; {
      z.process._pids pid=+12 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "上限を超えるPIDを拒否する"; {
      z.process._pids pid=2147483648 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "長すぎるPIDを拒否する"; {
      z.process._pids pid=99999999999999999999 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "数値以外のPIDを拒否する"; {
      z.process._pids pid=abc 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "空のポートを拒否する"; {
      z.process._pids port= 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "ポートの0を拒否する"; {
      z.process._pids port=0 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "上限を超えるポートを拒否する"; {
      z.process._pids port=65536 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "長すぎるポートを拒否する"; {
      z.process._pids port=99999999999999999999 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "負のポートを拒否する"; {
      z.process._pids port=-1 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "数値以外のポートを拒否する"; {
      z.process._pids port=abc 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "空の名前を拒否する"; {
      z.process._pids name= 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "未知のselectorを拒否する"; {
      z.process._pids unknown=123 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "位置引数を拒否する"; {
      z.process._pids 3000 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "指定なしと複数指定を拒否する"; {
      z.process._pids 2>/dev/null
      z.t.expect.status.is.false

      z.process._pids pid=123 port=3000 2>/dev/null
      z.t.expect.status.is.false
    }

    z.t.it "不正な指定の理由をstderrへ返す"; {
      local message=$(z.process._pids port=65536 2>&1)

      z.t.expect.includes "$message" "Invalid TCP port"
    }

    z.t.it "成功時は標準出力へ書き込まない"; {
      local output=$(z.process._pids pid=12345)

      z.t.expect.is.null "$output"
    }

    z.t.it "正のPIDをそのまま返す"; {
      z.process._pids pid=12345
      local lookup_status=$?
      local result=$REPLY

      z.t.expect "$lookup_status" 0
      z.t.expect "$result" 12345
    }
  }

  z.t.context "TCPポートを指定する場合"; {
    z.t.it "待受PIDだけを照会し重複を除去する"; {
      z.t.mock name=lsof behavior='
        z.is.eq "$*" "-nP -t -iTCP:3000 -sTCP:LISTEN" || return 2
        print -l -- 12345 23456 12345
      '

      z.process._pids port=3000
      local lookup_status=$?
      local pids=($REPLY)

      z.t.expect "$lookup_status" 0
      z.arr.join "${pids[@]}"
      z.t.expect.reply "12345 23456"
    }

    z.t.it "該当なしでは失敗する"; {
      z.t.mock name=lsof behavior="return 1"

      z.process._pids port=3000 2>/dev/null
      z.t.expect.status.is.false
    }

    z.t.it "照会失敗時は部分的な出力を採用しない"; {
      z.t.mock name=lsof behavior="print -l -- 12345; return 2"

      z.process._pids port=3000 2>/dev/null
      z.t.expect.status.is.false
    }

    z.t.it "不正なPIDを含む結果を拒否する"; {
      z.t.mock name=lsof behavior="print -l -- 12345 -1"

      z.process._pids port=3000 2>/dev/null
      z.t.expect.status.is.false
    }
  }

  z.t.context "プロセス名を指定する場合"; {
    z.t.it "部分一致と正規表現を使わず完全一致で選ぶ"; {
      z.t.mock name=ps behavior='
        z.is.eq "$*" "-A -o pid= -o comm=" || return 2
        print -r -- " 12345 node"
        print -r -- " 23456 node-helper"
        print -r -- " 34567 node"
      '

      z.process._pids name=node
      local lookup_status=$?
      local pids=($REPLY)

      z.t.expect "$lookup_status" 0
      z.arr.join "${pids[@]}"
      z.t.expect.reply "12345 34567"
    }

    z.t.it "特殊文字と空白を含む名前をリテラルとして扱う"; {
      z.t.mock name=ps behavior='print -r -- " 12345 n.[x] app"; print -r -- " 23456 n.x app"'

      z.process._pids "name=n.[x] app"

      z.t.expect.reply 12345
    }

    z.t.it "falseという名前を数値へ変換しない"; {
      z.t.mock name=ps behavior='print -r -- " 12345 false"'

      z.process._pids name=false

      z.t.expect.reply 12345
    }

    z.t.it "該当なしでは失敗する"; {
      z.t.mock name=ps behavior='print -r -- " 12345 another"'

      z.process._pids name=missing 2>/dev/null

      z.t.expect.status.is.false
    }

    z.t.it "psの失敗を伝える"; {
      z.t.mock name=ps behavior='print -r -- " 12345 node"; return 2'

      z.process._pids name=node 2>/dev/null

      z.t.expect.status.is.false
    }
  }
}

z.t.describe "z.process.list"; {
  z.t.context "引数を指定しない場合"; {
    z.t.it "全件のPID・名前・TCP待受ポートを表示する"; {
      z.t.mock name=ps behavior='print -r -- " 123 node"; print -r -- " 456 worker app"'
      z.t.mock name=lsof behavior='print -l -- p123 n"*:3000"'

      local output=$(z.process.list)

      z.t.expect "$output" $'PID\tNAME\tPORTS\n123\tnode\t3000\n456\tworker app\t-'
    }

    z.t.it "ヘッダーを除いた行をREPLYにも返す"; {
      z.t.mock name=ps behavior='print -r -- " 123 node"'
      z.t.mock name=lsof behavior="return 1"

      z.process.list >/dev/null
      local list_status=$?
      local result=$REPLY

      z.t.expect "$list_status" 0
      z.t.expect "$result" $'123\tnode\t-'
    }
  }

  z.t.context "selectorを指定した場合"; {
    z.t.it "PIDで絞り込む"; {
      z.t.mock name=ps behavior='print -r -- " 123 node"; print -r -- " 456 worker"'
      z.t.mock name=lsof behavior="return 1"

      local output=$(z.process.list pid=456)

      z.t.expect "$output" $'PID\tNAME\tPORTS\n456\tworker\t-'
    }

    z.t.it "名前を完全一致で絞り込む"; {
      z.t.mock name=ps behavior='print -r -- " 123 node"; print -r -- " 456 node-helper"'
      z.t.mock name=lsof behavior="return 1"

      local output=$(z.process.list name=node)

      z.t.expect "$output" $'PID\tNAME\tPORTS\n123\tnode\t-'
    }

    z.t.it "ポートで対象を選びそのプロセスの待受ポートを表示する"; {
      z.t.mock name=ps behavior='print -r -- " 123 node"; print -r -- " 456 worker"'
      z.t.mock name=lsof behavior='
        if z.is.eq "$*" "-nP -t -iTCP:3000 -sTCP:LISTEN"; then
          print -l -- 123
        else
          print -l -- p123 n"*:3000" n"[::1]:4000"
        fi
      '

      local output=$(z.process.list port=3000)

      z.t.expect "$output" $'PID\tNAME\tPORTS\n123\tnode\t3000,4000'
    }

    z.t.it "存在しないPIDで空の一覧を成功扱いしない"; {
      z.t.mock name=ps behavior='print -r -- " 123 node"'
      z.t.mock name=lsof behavior="return 1"

      z.process.list pid=456 >/dev/null 2>&1

      z.t.expect.status.is.false
    }

    z.t.it "複数selectorを拒否する"; {
      z.process.list pid=123 name=node >/dev/null 2>&1

      z.t.expect.status.is.false
    }
  }

  z.t.context "照会が失敗した場合"; {
    z.t.it "psの失敗を返し一覧を表示しない"; {
      z.t.mock name=ps behavior='print -r -- " 123 node"; return 1'
      z.t.mock name=lsof behavior="return 1"

      z.process.list >/dev/null 2>&1

      z.t.expect.status.is.false
    }

    z.t.it "ポート取得の失敗を返す"; {
      z.t.mock name=ps behavior='print -r -- " 123 node"'
      z.t.mock name=lsof behavior="return 127"

      z.process.list >/dev/null 2>&1

      z.t.expect.status.is.false
    }
  }
}

z.t.describe "z.process の属性"; {
  z.t.it "実行中のシェルについて名前・親PID・グループ・状態・開始時刻を読み取る"; {
    z.process.name pid=$$
    z.t.expect.includes "$REPLY" "zsh"
    z.process.ppid pid=$$
    z.t.expect.reply "$PPID"
    z.process.pgid pid=$$
    local group=$REPLY
    z.t.expect "$group" "$(ps -p $$ -o pgid= | tr -d ' ')"
    z.process.state pid=$$
    [[ $REPLY == ? ]]
    z.t.expect.status.is.true
    z.process.started pid=$$
    [[ -n $REPLY ]]
    z.t.expect.status.is.true
    z.process.command pid=$$
    z.t.expect.includes "$REPLY" "zsh"
  }

  z.t.it "PID以外の条件や複数指定を受け付けない"; {
    z.process.name name=zsh
    z.t.expect.status.is.false
    z.process.ppid pid=1 pid=2 2>/dev/null
    z.t.expect.status.is.false
  }
}

z.t.describe "z.process.list の取得範囲"; {
  z.t.it "pid指定ではpsとlsofの両方で対象を限定する"; {
    z.t.mock name=ps behavior='
      [[ $* == "-p 456 -o pid= -o comm=" ]] || return 2
      print "456 worker"
    '
    z.t.mock name=lsof behavior='
      [[ $* == "-nP -w -a -p 456 -iTCP -sTCP:LISTEN -Fpn" ]] || return 2
      print -l p456 n127.0.0.1:8080
    '
    z.process.list pid=456 >/dev/null
    z.t.expect.reply $'456\tworker\t8080'
  }

  z.t.it "ポートの部分一致を除き未選択の待受も同じ照会から取得する"; {
    z.t.mock name=ps behavior='print -l "123 a" "456 b"'
    z.t.mock name=lsof behavior='
      [[ $* == "-nP -w -iTCP -sTCP:LISTEN -Fpn" ]] || return 2
      print -l p123 "n*:8080" p456 "n*:80" "n*:443"
    '
    z.process.list port=80 >/dev/null
    z.t.expect.reply $'456\tb\t80,443'
  }
}

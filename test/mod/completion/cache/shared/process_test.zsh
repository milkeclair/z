source ${z_main}

z.t.describe "z.completion.cache.shared._result"; {
  z.t.context "同じソースと関数を使う場合"; {
    z.t.it "初回だけ構築して結果を再利用する"; {
      local root=$(mktemp -d /tmp/z-completion-test.XXXXXXXX)
      local -x XDG_CACHE_HOME="$root/cache"
      local saved_z_root=$z_root
      z_root="$root"
      local count=0
      z.file.write path="$root/source.zsh" content=fixture
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        (( count++ ))
        z.file.write path="$result" content=built
      '

      local first_status second_status first second
      z.completion.cache.shared._result result="$root/first"
      first_status=$?
      z.completion.cache.shared._result result="$root/second"
      second_status=$?
      z.file.read path="$root/first" && first=$REPLY
      z.file.read path="$root/second" && second=$REPLY
      z_root=$saved_z_root
      z.dir.remove path="$root"

      z.t.expect "$first_status" 0 skip_unmock=true
      z.t.expect "$second_status" 0 skip_unmock=true
      z.t.expect "$count" 1 skip_unmock=true
      z.t.expect "$first" built skip_unmock=true
      z.t.expect "$second" built
    }
  }

  z.t.context "キャッシュが破損した場合"; {
    z.t.it "同じキーでも再構築する"; {
      local root=$(mktemp -d /tmp/z-completion-test.XXXXXXXX)
      local -x XDG_CACHE_HOME="$root/cache"
      local saved_z_root=$z_root
      z_root="$root"
      local count=0
      z.file.write path="$root/source.zsh" content=fixture
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        (( count++ ))
        z.file.write path="$result" content=built
      '

      z.completion.cache.shared._result result="$root/first"
      z.completion.cache.shared._directory && local dir=$REPLY
      z.file.write path="$dir/result" content=corrupted
      z.completion.cache.shared._result result="$root/second"
      local code=$?
      z.file.read path="$root/second" && local second=$REPLY
      z_root=$saved_z_root
      z.dir.remove path="$root"

      z.t.expect "$code" 0 skip_unmock=true
      z.t.expect "$count" 2 skip_unmock=true
      z.t.expect "$second" built
    }
  }

  z.t.context "ソース内容が変更された場合"; {
    z.t.it "同じディレクトリでもキャッシュを無効にする"; {
      local root=$(mktemp -d /tmp/z-completion-test.XXXXXXXX)
      local -x XDG_CACHE_HOME="$root/cache"
      local saved_z_root=$z_root
      z_root="$root"
      local count=0
      z.file.write path="$root/source.zsh" content=fixture
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        (( count++ ))
        z.file.write path="$result" content="$count"
      '

      z.completion.cache.shared._result result="$root/first"
      z.file.write path="$root/source.zsh" content=changed
      z.completion.cache.shared._result result="$root/second"
      z.file.read path="$root/second" && local result=$REPLY
      z_root=$saved_z_root
      z.dir.remove path="$root"

      z.t.expect "$count" 2 skip_unmock=true
      z.t.expect "$result" 2
    }
  }

  z.t.context "読み込まれた関数名が変更された場合"; {
    z.t.it "ソースが同一でもキャッシュを作り直す"; {
      local root=$(mktemp -d /tmp/z-completion-test.XXXXXXXX)
      local -x XDG_CACHE_HOME="$root/cache"
      local saved_z_root=$z_root
      z_root="$root"
      local count=0
      z.file.write path="$root/source.zsh" content=fixture
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        (( count++ ))
        z.file.write path="$result" content="$count"
      '

      z.completion.cache.shared._result result="$root/first"
      z.fixture.shared_extra() { :; }
      z.completion.cache.shared._result result="$root/second"
      unfunction z.fixture.shared_extra
      z.file.read path="$root/second" && local read_back=$REPLY
      z_root=$saved_z_root
      z.dir.remove path="$root"

      z.t.expect "$count" 2 skip_unmock=true
      z.t.expect "$read_back" 2
    }
  }

  z.t.context "構築中にソースが変更された場合"; {
    z.t.it "古いキーで公開せず次回改めて構築する"; {
      local root=$(mktemp -d)
      local -x XDG_CACHE_HOME="$root/cache"
      local z_root="$root"
      local count=0
      z.file.write path="$root/source.zsh" content=initial
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        (( count++ ))
        if z.int.is.eq "$count" 1; then
          z.file.write path="$root/source.zsh" content=changed
        fi
        z.file.write path="$result" content="$count"
      '

      z.completion.cache.shared._result result="$root/first"
      z.completion.cache.shared._result result="$root/second"
      z.completion.cache.shared._result result="$root/third"
      z.file.read path="$root/third" && local third=$REPLY
      z.dir.remove path="$root"

      z.t.expect "$count" 2 skip_unmock=true
      z.t.expect "$third" 2
    }
  }

  z.t.context "構築が失敗した場合"; {
    z.t.it "失敗を返しロックを解放して次回構築する"; {
      local root=$(mktemp -d)
      local -x XDG_CACHE_HOME="$root/cache"
      local z_root="$root"
      local count=0
      z.file.write path="$root/source.zsh" content=fixture
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        (( count++ ))
        z.int.is.eq "$count" 1 && return 1
        z.file.write path="$result" content=built
      '

      z.completion.cache.shared._result result="$root/first"
      local first_status=$?
      z.completion.cache.shared._result result="$root/second"
      local second_status=$?
      z.file.read path="$root/second" && local second=$REPLY
      z.dir.remove path="$root"

      z.t.expect "$first_status" 1 skip_unmock=true
      z.t.expect "$second_status" 0 skip_unmock=true
      z.t.expect "$count" 2 skip_unmock=true
      z.t.expect "$second" built
    }
  }

  z.t.context "共有キャッシュのディレクトリが公開されている場合"; {
    z.t.it "共有せずに従来の構築へ戻る"; {
      local root=$(mktemp -d /tmp/z-completion-test.XXXXXXXX)
      local -x XDG_CACHE_HOME="$root/cache"
      local saved_z_root=$z_root
      z_root="$root"
      local count=0
      z.file.write path="$root/source.zsh" content=fixture
      z.dir.make path="$XDG_CACHE_HOME/z/completion"
      z.perm path="$XDG_CACHE_HOME/z/completion" mode=755
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        (( count++ ))
        z.file.write path="$result" content=built
      '

      z.completion.cache.shared._result result="$root/first"
      z.completion.cache.shared._result result="$root/second"
      z.file.read path="$root/second" && local result=$REPLY
      z_root=$saved_z_root
      z.dir.remove path="$root"

      z.t.expect "$count" 2 skip_unmock=true
      z.t.expect "$result" built
    }
  }

  z.t.context "キャッシュを構築中のプロセスが終了した場合"; {
    z.t.it "ロックを解放して後続が構築できる"; {
      local root=$(mktemp -d /tmp/z-completion-test.XXXXXXXX)
      local -x XDG_CACHE_HOME="$root/cache"
      local -x Z_ROOT=${z_main:h}
      local -x Z_COMPLETION_TEST_ROOT="$root"
      local child='
        source "$Z_ROOT/main.zsh"
        z.completion.cache.build._result() {
          z.arg.named result "$@" && local result=$REPLY
          if z.is.eq "$Z_COMPLETION_TEST_BLOCK" 1; then
            z.file.make path="$Z_COMPLETION_TEST_ROOT/started"
            zmodload zsh/zselect
            zselect -t 3000
          fi
          z.file.write path="$result" content=built
        }
        z.completion.cache.shared._result result="$1"
      '
      z_mode= Z_TEST_COUNT_DIR= Z_TEST_COMPACT_DIR= Z_COMPLETION_TEST_BLOCK=1 zsh -fc "$child" child "$root/first" &
      local one=$!
      local i
      for ((i=0; i<100; i++)); do
        z.file.exists "$root/started" && break
        sleep 0.05
      done
      local started=false
      z.file.exists "$root/started" && started=true
      z_mode= Z_TEST_COUNT_DIR= Z_TEST_COMPACT_DIR= Z_COMPLETION_TEST_BLOCK=0 zsh -fc "$child" child "$root/second" &
      local two=$!
      kill -TERM "$one" 2>/dev/null
      wait "$one" 2>/dev/null
      for ((i=0; i<100; i++)); do
        kill -0 "$two" 2>/dev/null || break
        sleep 0.05
      done
      if kill -0 "$two" 2>/dev/null; then kill -TERM "$two" 2>/dev/null; fi
      wait "$two"
      local code=$?
      local second=""
      z.file.exists "$root/second" && z.file.read path="$root/second" && second=$REPLY
      z.dir.remove path="$root"

      z.t.expect "$started" true
      z.t.expect "$code" 0
      z.t.expect "$second" built
    }
  }

  z.t.context "複数プロセスが同時に呼び出す場合"; {
    z.t.it "一つだけ構築し待機プロセスが同じ結果を取得する"; {
      local root=$(mktemp -d /tmp/z-completion-test.XXXXXXXX)
      local -x XDG_CACHE_HOME="$root/cache"
      local -x Z_ROOT=${z_main:h}
      local -x Z_COMPLETION_TEST_ROOT="$root"
      local child='
        source "$Z_ROOT/main.zsh"
        z.completion.cache.build._result() {
          z.arg.named result "$@" && local result=$REPLY
          z.file.write.last path="$Z_COMPLETION_TEST_ROOT/calls" content=build
          sleep 1
          z.file.write path="$result" content=built
        }
        z.completion.cache.shared._result result="$1"
      '
      z_mode= Z_TEST_COUNT_DIR= Z_TEST_COMPACT_DIR= zsh -fc "$child" child "$root/first" &
      local one=$!
      z_mode= Z_TEST_COUNT_DIR= Z_TEST_COMPACT_DIR= zsh -fc "$child" child "$root/second" &
      local two=$!
      wait "$one"
      local first_status=$?
      wait "$two"
      local second_status=$?
      z.file.read path="$root/calls" && local calls=$REPLY
      z.file.read path="$root/first" && local first=$REPLY
      z.file.read path="$root/second" && local second=$REPLY
      z.dir.remove path="$root"

      z.t.expect "$first_status" 0
      z.t.expect "$second_status" 0
      z.t.expect "$calls" build
      z.t.expect "$first" built
      z.t.expect "$second" built
    }
  }
}

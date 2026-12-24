source ${z_main}

z.t.describe "z.completion.cache.shared._result"; {
  z.t.context "同じソースと関数を使う場合"; {
    z.t.it "初回だけ構築して結果を再利用する"; {
      local root=$(mktemp -d /tmp/z-completion-test.XXXXXXXX)
      local -x XDG_CACHE_HOME="$root/cache"
      local saved_z_root=$z_root
      z_root="$root"
      local count=0
      print -r 'fixture' > "$root/source.zsh"
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        (( count++ ))
        print -r -- "built" > "$result"
      '

      local first_status second_status first second
      z.completion.cache.shared._result result="$root/first"
      first_status=$?
      z.completion.cache.shared._result result="$root/second"
      second_status=$?
      first=$(<"$root/first")
      second=$(<"$root/second")
      z_root=$saved_z_root
      command rm -rf -- "$root"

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
      print -r 'fixture' > "$root/source.zsh"
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        (( count++ ))
        print -r -- "built" > "$result"
      '

      z.completion.cache.shared._result result="$root/first"
      z.completion.cache.shared._directory && local dir=$REPLY
      print -r -- corrupted > "$dir/result"
      z.completion.cache.shared._result result="$root/second"
      local code=$?
      local second=$(<"$root/second")
      z_root=$saved_z_root
      command rm -rf -- "$root"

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
      print -r 'fixture' > "$root/source.zsh"
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        (( count++ ))
        print -r -- "$count" > "$result"
      '

      z.completion.cache.shared._result result="$root/first"
      print -r 'changed' > "$root/source.zsh"
      z.completion.cache.shared._result result="$root/second"
      local result=$(<"$root/second")
      z_root=$saved_z_root
      command rm -rf -- "$root"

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
      print -r 'fixture' > "$root/source.zsh"
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        (( count++ ))
        print -r -- "$count" > "$result"
      '

      z.completion.cache.shared._result result="$root/first"
      z.fixture.shared_extra() { :; }
      z.completion.cache.shared._result result="$root/second"
      unfunction z.fixture.shared_extra
      local read_back=$(<"$root/second")
      z_root=$saved_z_root
      command rm -rf -- "$root"

      z.t.expect "$count" 2 skip_unmock=true
      z.t.expect "$read_back" 2
    }
  }

  z.t.context "共有キャッシュのディレクトリが公開されている場合"; {
    z.t.it "共有せずに従来の構築へ戻る"; {
      local root=$(mktemp -d /tmp/z-completion-test.XXXXXXXX)
      local -x XDG_CACHE_HOME="$root/cache"
      local saved_z_root=$z_root
      z_root="$root"
      local count=0
      print -r 'fixture' > "$root/source.zsh"
      mkdir -p "$XDG_CACHE_HOME/z/completion"
      chmod 755 "$XDG_CACHE_HOME/z/completion"
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        (( count++ ))
        print -r -- "built" > "$result"
      '

      z.completion.cache.shared._result result="$root/first"
      z.completion.cache.shared._result result="$root/second"
      local result=$(<"$root/second")
      z_root=$saved_z_root
      command rm -rf -- "$root"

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
          if [[ "$Z_COMPLETION_TEST_BLOCK" == 1 ]]; then
            : > "$Z_COMPLETION_TEST_ROOT/started"
            zmodload zsh/zselect
            zselect -t 3000
          fi
          print -r -- built > "$result"
        }
        z.completion.cache.shared._result result="$1"
      '
      z_mode= Z_TEST_COUNT_DIR= Z_TEST_COMPACT_DIR= Z_COMPLETION_TEST_BLOCK=1 zsh -fc "$child" child "$root/first" &
      local one=$!
      local i
      for ((i=0; i<100; i++)); do
        [[ -f "$root/started" ]] && break
        sleep 0.05
      done
      local started=false
      [[ -f "$root/started" ]] && started=true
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
      [[ -f "$root/second" ]] && second=$(<"$root/second")
      command rm -rf -- "$root"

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
          print -r -- build >> "$Z_COMPLETION_TEST_ROOT/calls"
          sleep 1
          print -r -- built > "$result"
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
      local calls=$(<"$root/calls")
      local first=$(<"$root/first")
      local second=$(<"$root/second")
      command rm -rf -- "$root"

      z.t.expect "$first_status" 0
      z.t.expect "$second_status" 0
      z.t.expect "$calls" build
      z.t.expect "$first" built
      z.t.expect "$second" built
    }
  }
}

source ${z_main}

z.t.describe "z.completion.cache.shared._publish"; {
  z.t.context "結果ファイルを公開する場合"; {
    z.t.it "内容を変えずmanifestとともに保存する"; {
      local root=$(mktemp -d)
      z.file.write path="$root/job" content=abc
      z.dir.make path="$root/cache"

      z.completion.cache.shared._publish dir="$root/cache" key=key result="$root/job"

      z.t.expect.status.is.true
      z.file.read path="$root/cache/result"
      z.t.expect.reply abc
      z.file.read path="$root/cache/manifest"
      z.t.expect.reply "key ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
      z.dir.remove path="$root"
    }
  }

  z.t.context "結果ファイルが存在しない場合"; {
    z.t.it "falseを返し既存のキャッシュを変更しない"; {
      local root=$(mktemp -d)
      z.dir.make path="$root/cache"
      z.file.write path="$root/cache/result" content=abc
      z.file.write path="$root/cache/manifest" content="old ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"

      z.completion.cache.shared._publish dir="$root/cache" key=new result="$root/missing" 2>/dev/null

      z.t.expect.status.is.false
      z.file.read path="$root/cache/result"
      z.t.expect.reply abc
      z.file.read path="$root/cache/manifest"
      z.t.expect.reply "old ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
      z.dir.remove path="$root"
    }
  }
}

z.t.describe "z.completion.cache.shared._result"; {
  z.t.context "resultを指定しない場合"; {
    z.t.it "falseを返す"; {
      z.completion.cache.shared._result

      z.t.expect.status.is.false
    }
  }

  z.t.context "同じソースを使用する場合"; {
    z.t.it "初回の結果を再利用する"; {
      local root=$(mktemp -d)
      local -x XDG_CACHE_HOME="$root/cache"
      local original_z_root=$z_root
      z_root=$root
      z.file.write path="$root/source.zsh" content=fixture
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        z.file.write path="$result" content=built
      '

      z.completion.cache.shared._result result="$root/first"
      z.t.expect.status.is.true skip_unmock=true
      z.completion.cache.shared._result result="$root/second"
      z.t.expect.status.is.true skip_unmock=true

      z.t.mock.result name="z.completion.cache.build._result"
      z.t.expect.reply "result=$root/first"
      z.file.read path="$root/second"
      z.t.expect.reply built
      z_root=$original_z_root
      z.dir.remove path="$root"
    }
  }

  z.t.context "キャッシュが破損した場合"; {
    z.t.it "再構築して結果を返す"; {
      local root=$(mktemp -d)
      local -x XDG_CACHE_HOME="$root/cache"
      local original_z_root=$z_root
      z_root=$root
      z.file.write path="$root/source.zsh" content=fixture
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        z.file.write path="$result" content=built
      '

      z.completion.cache.shared._result result="$root/first"
      z.completion.cache.shared._directory
      z.file.write path="$REPLY/result" content=corrupt
      z.completion.cache.shared._result result="$root/second"

      z.t.expect.status.is.true skip_unmock=true
      z.t.mock.result name="z.completion.cache.build._result"
      z.arr.join.line "${REPLY[@]}"
      z.t.expect.reply "result=$root/first"$'
'"result=$root/second"
      z.file.read path="$root/second"
      z.t.expect.reply built
      z_root=$original_z_root
      z.dir.remove path="$root"
    }
  }

  z.t.context "ソース内容が変更された場合"; {
    z.t.it "以前のキャッシュを再利用しない"; {
      local root=$(mktemp -d)
      local -x XDG_CACHE_HOME="$root/cache"
      local original_z_root=$z_root
      z_root=$root
      z.file.write path="$root/source.zsh" content=fixture
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        z.file.read path="$root/source.zsh"
        z.file.write path="$result" content="$REPLY"
      '

      z.completion.cache.shared._result result="$root/first"
      z.file.write path="$root/source.zsh" content=changed
      z.completion.cache.shared._result result="$root/second"

      z.t.expect.status.is.true skip_unmock=true
      z.t.mock.result name="z.completion.cache.build._result"
      z.arr.join.line "${REPLY[@]}"
      z.t.expect.reply "result=$root/first"$'
'"result=$root/second"
      z.file.read path="$root/second"
      z.t.expect.reply changed
      z_root=$original_z_root
      z.dir.remove path="$root"
    }
  }

  z.t.context "読み込まれた関数名が変更された場合"; {
    z.t.it "以前のキャッシュを再利用しない"; {
      local root=$(mktemp -d)
      local -x XDG_CACHE_HOME="$root/cache"
      local original_z_root=$z_root
      z_root=$root
      z.file.write path="$root/source.zsh" content=fixture
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        z.file.write path="$result" content=built
      '

      z.completion.cache.shared._result result="$root/first"
      z.fixture.shared_extra() { :; }
      {
        z.completion.cache.shared._result result="$root/second"

        z.t.expect.status.is.true skip_unmock=true
        z.t.mock.result name="z.completion.cache.build._result"
        z.arr.join.line "${REPLY[@]}"
        z.t.expect.reply "result=$root/first"$'
'"result=$root/second"
      } always {
        unfunction z.fixture.shared_extra
        z_root=$original_z_root
        z.dir.remove path="$root"
      }
    }
  }

  z.t.context "構築中にソースが変更された場合"; {
    z.t.it "以前の結果を公開せず次回構築する"; {
      local root=$(mktemp -d)
      local -x XDG_CACHE_HOME="$root/cache"
      local original_z_root=$z_root
      z_root=$root
      z.file.write path="$root/source.zsh" content=initial
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        z.file.read path="$root/source.zsh"
        local source_content=$REPLY
        z.is.eq "$source_content" initial && z.file.write path="$root/source.zsh" content=changed
        z.file.write path="$result" content="$source_content"
      '

      z.completion.cache.shared._result result="$root/first"
      z.completion.cache.shared._result result="$root/second"
      z.completion.cache.shared._result result="$root/third"

      z.t.expect.status.is.true skip_unmock=true
      z.t.mock.result name="z.completion.cache.build._result"
      z.arr.join.line "${REPLY[@]}"
      z.t.expect.reply "result=$root/first"$'
'"result=$root/second"
      z.file.read path="$root/third"
      z.t.expect.reply changed
      z_root=$original_z_root
      z.dir.remove path="$root"
    }
  }

  z.t.context "構築が失敗した場合"; {
    z.t.it "失敗を返しロックを解放する"; {
      local root=$(mktemp -d)
      local -x XDG_CACHE_HOME="$root/cache"
      local original_z_root=$z_root
      z_root=$root
      z.file.write path="$root/source.zsh" content=fixture
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        z.is.eq "$result" "$root/first" && return 1
        z.file.write path="$result" content=built
      '

      z.completion.cache.shared._result result="$root/first"
      z.t.expect.status.is.false skip_unmock=true
      z.completion.cache.shared._result result="$root/second"

      z.t.expect.status.is.true
      z.file.read path="$root/second"
      z.t.expect.reply built
      z_root=$original_z_root
      z.dir.remove path="$root"
    }
  }

  z.t.context "共有キャッシュを準備できない場合"; {
    z.t.it "従来の構築へ委譲する"; {
      local root=$(mktemp -d)
      z.t.mock name="z.completion.cache.shared._prepare" behavior="return 1"
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        z.file.write path="$result" content=built
      '

      z.completion.cache.shared._result result="$root/result"

      z.t.expect.status.is.true skip_unmock=true
      z.t.mock.result name="z.completion.cache.build._result"
      z.t.expect.reply "result=$root/result"
      z.file.read path="$root/result"
      z.t.expect.reply built
      z.dir.remove path="$root"
    }
  }

  z.t.context "ロックを取得できない場合"; {
    z.t.it "従来の構築へ委譲する"; {
      local root=$(mktemp -d)
      local -x XDG_CACHE_HOME="$root/cache"
      z.t.mock name="z.completion.cache.shared._lock" behavior="return 1"
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        z.file.write path="$result" content=built
      '

      z.completion.cache.shared._result result="$root/result"

      z.t.expect.status.is.true skip_unmock=true
      z.t.mock.result name="z.completion.cache.build._result"
      z.t.expect.reply "result=$root/result"
      z.file.read path="$root/result"
      z.t.expect.reply built
      z.dir.remove path="$root"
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


z.t.describe "z.completion.cache.shared._prepare"; {
  z.t.context "キャッシュ先が未作成の場合"; {
    z.t.it "所有者が利用できるディレクトリを作成する"; {
      local root=$(mktemp -d)
      local -x XDG_CACHE_HOME="$root/cache"

      z.completion.cache.shared._prepare
      local dir=$REPLY
      z.completion.cache.shared.is._private_dir "$dir"

      z.t.expect.status.is.true
      z.t.expect.includes "$dir" "$XDG_CACHE_HOME/z/completion/"
      z.dir.remove path="$root"
    }
  }

  z.t.context "他者が読み取れるディレクトリの場合"; {
    z.t.it "falseを返す"; {
      local root=$(mktemp -d)
      local -x XDG_CACHE_HOME="$root/cache"
      z.dir.make path="$XDG_CACHE_HOME/z/completion"
      z.perm path="$XDG_CACHE_HOME/z/completion" mode=755

      z.completion.cache.shared._prepare

      z.t.expect.status.is.false
      z.dir.remove path="$root"
    }
  }
}

z.t.describe "z.completion.cache.shared._lock"; {
  z.t.context "ロックファイルが未作成の場合"; {
    z.t.it "ロックを取得してfdを返す"; {
      local dir=$(mktemp -d)
      zmodload zsh/system

      z.completion.cache.shared._lock "$dir/lock"
      local result_code=$? lock_fd=$REPLY

      z.t.expect "$result_code" 0
      z.int.is.positive "$lock_fd"
      z.t.expect.status.is.true
      zsystem flock -u "$lock_fd"
      z.t.expect.status.is.true
      z.dir.remove path="$dir"
    }
  }

  z.t.context "ロックファイルがシンボリックリンクの場合"; {
    z.t.it "falseを返す"; {
      local dir=$(mktemp -d)
      z.file.make path="$dir/other"
      ln -s "$dir/other" "$dir/lock"

      z.completion.cache.shared._lock "$dir/lock"

      z.t.expect.status.is.false
      z.dir.remove path="$dir"
    }
  }
}

z.t.describe "z.completion.cache.shared._locked_result"; {
  z.t.context "キーを生成できない場合"; {
    z.t.it "従来の構築へ委譲する"; {
      local dir=$(mktemp -d)
      z.t.mock name="z.completion.cache.shared._key" behavior="return 1"
      z.t.mock name="z.completion.cache.build._result" behavior='
        z.arg.named result "$@" && local result=$REPLY
        z.file.write path="$result" content=built
      '

      z.completion.cache.shared._locked_result dir="$dir" result="$dir/job"

      z.t.expect.status.is.true skip_unmock=true
      z.t.mock.result name="z.completion.cache.build._result"
      z.t.expect.reply "result=$dir/job"
      z.file.read path="$dir/job"
      z.t.expect.reply built
      z.dir.remove path="$dir"
    }
  }
}

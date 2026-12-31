source ${z_main}

z.t.describe "z.governor.init._join"; {
  z.t.it "起動設定だけで参加関数を読み込める"; {
    z.governor.init._join
    local line=$REPLY
    local result=$(z_mode= Z_DAEMON_DIR=/tmp/z_t/inactive zsh -fc "$line && whence -w z.governor.join")
    z.t.expect "$result" "z.governor.join: function"
  }

  z.t.it "既に参加関数があれば読み込み直さない"; {
    z.governor.init._join
    local result=$(zsh -fc "z.governor.join() { print loaded; }; $REPLY")
    z.t.expect "$result" loaded
  }

  z.t.it "非対話シェルではテストや補完まで初期化しない"; {
    z.governor.init._join
    local line=$REPLY
    local result=$(z_mode= Z_DAEMON_DIR=/tmp/z_t/inactive zsh -fc "$line; print -- \$+functions[z.t] \$+functions[z.completion.enable]")
    z.t.expect "$result" "0 0"
  }
}

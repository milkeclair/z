source ${z_main}

z.t.describe "z.governor.init._join"; {
  z.t.it "起動設定だけで参加関数を読み込める"; {
    z.governor.init._join
    local line=$REPLY
    local result=$(Z_DAEMON_DIR=/tmp/z_t/inactive zsh -fc "$line && whence -w z.governor.join")
    z.t.expect "$result" "z.governor.join: function"
  }
}

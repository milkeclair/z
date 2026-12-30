source ${z_main}

z.t.describe "z.wtproxy.entry.compose._name"; {
  z.t.context "branch labelを指定した場合"; {
    z.t.it "project名とbranch slugとhashからcompose project名を返す"; {
      z.t.mock name="z.wtproxy._config" behavior='
        local -A config=(project sample)
        z.hash.entries config
      '
      z.wtproxy.entry.compose._name feat/example

      z.t.expect.reply "sample_feat_example_b671591e"
    }
  }

  z.t.context "生成名が長い場合"; {
    z.t.it "63文字以内に切り詰める"; {
      z.t.mock name="z.wtproxy._config" behavior='
        local -A config=(project very_long_project_name_for_compose)
        z.hash.entries config
      '

      z.wtproxy.entry.compose._name "feat/very-long-branch-name-for-compose-project-name"

      z.t.expect "${#REPLY}" 63
    }
  }
}

source ${z_main}

z.t.describe "z.hash.json._render"; {
  z.t.context "1,100階層の辞書を取得する場合"; {
    z.t.it "全階層をJSONに変換できる"; {
      local -A config=()
      local pointer="" next="" level
      for (( level=1; level<=1100; ++level )); do
        next="$pointer/x"
        config[0:$pointer]=$next
        config[count:$pointer]=1
        config[kind:$next]=hash
        pointer=$next
      done

      z.hash.get config path=
      local json=$REPLY[2]

      z.t.expect "${#json}" "$((1099 * 6 + 2))"
    }
  }
}

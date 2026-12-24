source ${z_main}

z.t.describe "z.completion.cache.shared._parse_digest"; {
  z.t.it "コマンドの出力からダイジェストを取得する"; {
    local digest=ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
    z.completion.cache.shared._parse_digest "$digest  -"
    local code=$?
    local actual=$REPLY
    z.t.expect "$code" 0
    z.t.expect "$actual" "$digest"
  }

  z.t.it "不正なダイジェストを拒否する"; {
    z.completion.cache.shared._parse_digest "invalid  -"
    z.t.expect $? 1
  }
}

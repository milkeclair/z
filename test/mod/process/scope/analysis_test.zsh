source ${z_main}

z.t.describe "z.process.scope.list"; {
  z.t.it "起点になるPIDを必須にする"; {
    z.process.scope.list
    z.t.expect.status.is.false
  }
}

z.t.describe "z.process.scope.sample"; {
  z.t.it "1回のpsで入れ子の起点を分け、除外した処理の子孫を含めない"; {
    local -A registered=(10 root 11 child 20 old) skip=(13 true)
    local query=/tmp/z_t/queries
    z.dir.make path=/tmp/z_t
    z.t.mock name=ps behavior='
      print query >> "$query"
      print -l "10 1 0:01.00 10 root" "11 10 0:02.00 20 child" "12 11 0:00.25 30 leaf" "13 10 0:01.00 1 skip" "14 13 0:01.00 1 skipped" "20 1 0:00.00 1 new"
    '
    z.process.scope.sample roots=registered exclude=skip
    local rows=("${REPLY[@]}")
    z.arr.sort "${rows[@]}"
    z.t.expect.reply.is.arr "10 10 1000000 10240 root" "11 11 2000000 20480 child" "11 12 250000 30720 leaf"
    z.file.read path="$query"
    z.t.expect.reply query
  }

  z.t.it "起点がなければpsの実行を省く"; {
    local -A empty_roots=()
    z.t.mock name=ps behavior='return 1'
    z.process.scope.sample roots=empty_roots
    local code=$? result=("${REPLY[@]}")
    z.t.expect "$code" 0
    z.t.expect "${#result}" 0
  }
}

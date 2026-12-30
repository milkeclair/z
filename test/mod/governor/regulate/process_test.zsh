source ${z_main}

z.t.describe "z.governor.regulate._order"; {
  z.t.it "高負荷の検知順に並び、30秒で交代し、終了時は即座に繰り上げる"; {
    local -A zgov_time=(1 1 2 1 3 1) zgov_hot=(1 2 2 3 3 3) zgov_cold=()
    local -a zgov_queue=()
    local zgov_turn=0
    z.governor.regulate._order 10
    z.t.expect "$zgov_queue" "2 3"
    zgov_hot[1]=3
    z.governor.regulate._order 39
    z.t.expect "$zgov_queue" "2 3 1"
    z.governor.regulate._order 40
    z.t.expect "$#zgov_queue" 3
    z.t.expect "$zgov_queue" "3 1 2"
    unset 'zgov_time[3]'
    z.governor.regulate._order 41
    z.t.expect "$zgov_queue" "1 2"
    zgov_hot[1]=0
    zgov_cold[1]=5
    z.governor.regulate._order 42
    z.t.expect "$zgov_queue" "2"
  }
}

z.t.describe "z.governor.regulate._apply"; {
  z.t.it "先頭の追加制限を外して残りを各4分の1にする"; {
    local -A zgov_time=(1 1 2 1 3 1) zgov_share=(1 3)
    local -a zgov_queue=(1 2 3)
    z.t.mock name=z.governor.adapter._limit behavior=':'
    z.governor.regulate._apply 0
    z.t.expect "$zgov_share[1]" 0
    z.t.expect "$zgov_share[2]" 4
    z.t.expect "$zgov_share[3]" 4
  }
}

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
    local -A zgov_time=(1 1 2 1 3 1) zgov_share=(1 3) zgov_weight=()
    local -a zgov_queue=(1 2 3)
    z.t.mock name=z.governor.adapter._limit behavior=':'
    z.governor.regulate._apply 0
    z.t.expect "$zgov_share[1]" 0
    z.t.expect "$zgov_share[2]" 4
    z.t.expect "$zgov_share[3]" 4
  }

  z.t.it "一部の制限に失敗してもほかの起点を処理し、失敗を呼び出し側に返す"; {
    local -A zgov_time=(1 10 2 20) zgov_share=() zgov_weight=()
    local -a zgov_queue=()
    z.t.mock name=z.governor.adapter._limit behavior='[[ $1 != 1 ]]; return $?'
    z.governor.regulate._apply 1
    z.t.expect.status.is.false
    z.t.expect "$zgov_share[2]" 2
  }

  z.t.it "逼迫しても先頭の上限を外し30秒後に優先枠を移す"; {
    local -A zgov_time=(11 1 22 1 33 1) zgov_share=() zgov_weight=()
    local -A zgov_hot=(11 3 22 3 33 3) zgov_cold=()
    local -a zgov_queue=(11 22 33)
    local zgov_pressure=1 zgov_turn=10
    z.t.mock name=z.governor.adapter._limit behavior='return 0'
    z.governor.regulate._apply 0
    local first="$zgov_share[11] $zgov_share[22] $zgov_share[33] $zgov_weight[11]"
    z.governor.regulate._order 40
    z.governor.regulate._apply 0
    local second="$zgov_share[11] $zgov_share[22] $zgov_share[33] $zgov_weight[11] $zgov_weight[22]"
    z.t.expect "$first" "0 4 4 200"
    z.t.expect "$second" "4 0 4 100 200"
  }

  z.t.it "Linuxで単独なら共有上限だけを残し先頭の重みも解除する"; {
    local OSTYPE=linux-gnu
    local -A zgov_time=(11 1) zgov_share=(11 4) zgov_weight=(11 200)
    local -a zgov_queue=(11)
    local zgov_pressure=1
    z.t.mock name=z.governor.adapter._limit behavior='return 0'
    z.governor.regulate._apply 0
    z.t.expect "$zgov_share[11]" 0
    z.t.expect "$zgov_weight[11]" 100
  }

  z.t.it "Macで単独なら全体の制御目標を超えた時だけ優先度を下げる"; {
    local OSTYPE=darwin zgov_pressure=1
    local -A zgov_time=(11 1) zgov_share=() zgov_weight=()
    local -a zgov_queue=(11)
    z.t.mock name=z.governor.adapter._limit behavior='return 0'
    z.governor.regulate._apply 0
    local limited=$zgov_share[11]
    zgov_pressure=0
    z.governor.regulate._apply 0
    z.t.expect "$limited" 1
    z.t.expect "$zgov_share[11]" 0
  }
}

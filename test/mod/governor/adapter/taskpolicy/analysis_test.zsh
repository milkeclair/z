source ${z_main}

z.t.describe "z.governor.adapter.taskpolicy._targets"; {
  z.t.it "制限開始前から低優先度の子を操作対象から外す"; {
    local zgov_dir=/tmp/z_t/priority
    local -A zgov_members=(10 "10 11") zgov_parent=(11 10)
    local -A zgov_priority=(10 31 11 4) zgov_stamp=(10 before 11 child)
    z.governor.adapter.taskpolicy._targets 10 2
    z.t.expect.reply.is.arr "10 true before" "11 false child"
  }

  z.t.it "管理下で生まれた子と、操作対象外の親から生まれた子を区別する"; {
    local zgov_dir=/tmp/z_t/priority
    z.dir.make path="$zgov_dir"
    z.file.write path="$zgov_dir/throttled.10" content=$'10 true before\n11 false child\n'
    local -A zgov_members=(10 "10 11 12 13 14") zgov_parent=(11 10 12 10 13 11 14 10)
    local -A zgov_priority=(10 4 11 4 12 4 13 4 14 31) zgov_stamp=(10 before 11 child 12 new 13 other 14 normal)
    z.governor.adapter.taskpolicy._targets 10 0
    z.t.expect.reply.is.arr "10 true before" "11 false child" "12 true new" "13 false other"
  }

  z.t.it "起点が終了した後は保存済みの時刻で子を再照合できる"; {
    local zgov_dir=/tmp/z_t/orphan
    z.dir.make path="$zgov_dir"
    z.file.write path="$zgov_dir/throttled.10" content=$'11 true child\n'
    local -A zgov_members=() zgov_stamp=()
    z.governor.adapter.taskpolicy._targets 10 0
    z.t.expect.reply.is.arr "11 true child"
  }
}

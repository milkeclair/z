source ${z_main}

z.t.describe "z.governor.adapter.taskpolicy._targets"; {
  z.t.it "起点が終了した後は保存済みの時刻で子を再照合できる"; {
    local zgov_dir=/tmp/z_t/orphan
    z.dir.make path="$zgov_dir"
    z.file.write path="$zgov_dir/throttled.10" content=$'11 child\n'
    local -A zgov_members=() zgov_stamp=()
    z.governor.adapter.taskpolicy._targets 10
    z.t.expect.reply.is.arr "11 child"
  }

  z.t.it "起点のPIDが再利用されたときに別の子を追加しない"; {
    local zgov_dir=/tmp/z_t/reused
    z.dir.make path="$zgov_dir"
    z.file.write path="$zgov_dir/throttled.10" content=$'10 old\n'
    local -A zgov_members=(10 "10 12") zgov_stamp=(10 new 12 child)
    z.governor.adapter.taskpolicy._targets 10
    z.t.expect.reply.is.arr "10 old"
  }
}

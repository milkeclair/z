source ${z_main}

z.t.describe "z.governor.bench._wait"; {
  z.t.it "先頭の測定中に2番目が中断されても3番目は待つ"; {
    zmodload zsh/system
    local dir=$(mktemp -d /tmp/zgov-queue.XXXXXXXX)
    [[ -d $dir ]] || return 1
    local -a workers=()
    local i
    {
      for i in 1 2 3; do
        (
          z.governor.bench._wait "$dir" || exit 1
          print -r -- "$i" >> "$dir/order"
          if (( i == 1 )); then
            repeat 250; do
              [[ -e $dir/release ]] && break
              sleep 0.02
            done
          fi
        ) &
        workers+=($!)
        repeat 100; do
          [[ -f $dir/bench.wait.$i ]] && break
          sleep 0.01
        done
      done
      kill -TERM "$workers[2]" 2>/dev/null
      wait "$workers[2]" 2>/dev/null
      local first=$(<"$dir/order")
      : > "$dir/release"
      wait "$workers[1]"
      wait "$workers[3]"
      z.t.expect "$first" 1
      z.t.expect "$(<"$dir/order")" $'1\n3'
    } always {
      rm -f -- "$dir"/bench.wait.<->(N) "$dir/bench.order" "$dir/order" "$dir/release"
      rmdir "$dir"
    }
  }
}

# 専用の1行を更新して他の設定を保持する
#
# $1: 起動ファイル
# $2: 挿入する行
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.init._write /tmp/example/.zshrc 'z.governor.appoint cpu_per=50 memory_per=40'
#  # 結果: 設定が1件追加される
z.governor.init._write() {
  local file=$1 generated="$2 # z.governor.init" line
  [[ ! -e $file || ( -f $file && -r $file && -w $file ) ]] || return 1
  local -a lines=()
  if [[ -f $file ]]; then
    while IFS= read -r line || [[ -n $line ]]; do
      [[ $line == *' # z.governor.init' ]] || lines+=("$line")
    done < "$file"
  fi
  # シンボリックリンク先を維持する。
  (umask 077; print -rl -- "${lines[@]}" "$generated" >| "$file")
}

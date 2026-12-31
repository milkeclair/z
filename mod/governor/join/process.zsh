# .zshenvでは参加とディレクトリ更新に使うzの関数だけを読み込む
#
# $1: zのインストール先
# REPLY: null
# return: 0|1
#
# example:
#  z.governor.join._load "$Z_ROOT"
#  # 結果: z.governor.adapter._joinとその依存関数が利用可能になる
z.governor.join._load() {
  local root=$1 file
  local -a files=(
    "$root"/lib/{arg,arr,common,dir,file,hash,int,io,path,str,var}/**/*.zsh(N)
    "$root"/mod/{daemon,process}/**/(analysis|operator|process).zsh(N)
    "$root"/mod/governor/adapter/**/(analysis|operator|process).zsh(N)
  )
  for file in "${files[@]}"; do
    source "$file" || return 1
  done
}

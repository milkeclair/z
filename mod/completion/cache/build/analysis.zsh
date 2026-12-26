# 補完ドキュメントの構築対象となるソースファイルを取得する
#
# REPLY: ソースファイルのパスの配列
# return: null
#
# example:
#  # z_root=/tmp/zでmain.zsh、lib/a/process.zshが存在する場合
#  z.completion.cache.build._sources
#  # REPLYの要素例: "/tmp/z/main.zsh" "/tmp/z/lib/a/process.zsh"
z.completion.cache.build._sources() {
  REPLY=(
    "${z_root}"/*.zsh(N)
    "${z_root}"/lib/**/*.zsh(N)
    "${z_root}"/mod/**/*.zsh(N)
  )
}

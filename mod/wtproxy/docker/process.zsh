# ComposeプロジェクトのDockerリソースを削除する
#
# $1: Composeのプロジェクト名
# REPLY: null
# return: null
#
# example:
#  # sample_projectの未使用イメージ・ボリュームを削除できる場合
#  z.wtproxy.docker._prune sample_project
#  # 結果: そのComposeプロジェクトのイメージとボリュームが削除される
z.wtproxy.docker._prune() {
  local project_name=$1

  z.wtproxy.docker.image._ids "$project_name" || return 1
  local -a image_ids=("${(@)REPLY}")
  z.wtproxy.docker.volume._names "$project_name" || return 1
  local -a volume_names=("${(@)REPLY}")

  z.wtproxy.docker.image._remove ${image_ids[@]} || return 1
  z.wtproxy.docker.volume._remove ${volume_names[@]}
}

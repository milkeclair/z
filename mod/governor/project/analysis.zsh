# Git共通ディレクトリからプロジェクト名を取得する
#
# $1: ディレクトリ
# REPLY: プロジェクト名
# return: 0|1
#
# example:
#  z.governor.project._name /repo/example/src
#  # /repo/exampleがGitルートの場合のREPLY: example
z.governor.project._name() {
  local folder=$1
  REPLY=$folder:t
  [[ -d $folder ]] || return 0
  local project
  project=$(
    builtin cd -q -- "$folder" && z.git.wt.current.common_dir && print -r -- "$REPLY:h:t"
  ) 2>/dev/null
  [[ -n $project ]] && REPLY=$project
  return 0
}

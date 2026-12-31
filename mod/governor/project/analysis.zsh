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
  z.path.base "$folder"
  local fallback=${REPLY:-$folder}
  z.dir.exists "$folder" || { REPLY=$fallback; return 0; }
  local project
  project=$(
    builtin cd -q -- "$folder" || exit 1
    if z.git.wt.current.common_dir; then
      z.path.dir "$REPLY"
    else
      z.git.wt.current.root || exit 1
    fi
    z.path.base "$REPLY" && z.io message="$REPLY"
  ) 2>/dev/null
  REPLY=${project:-$fallback}
  return 0
}

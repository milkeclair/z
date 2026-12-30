# テストスイート内のcontext
#
# $1: contextの説明
# REPLY: null
# return: null
#
# example:
#  # 有効なdescribe内で実行する場合
#  z.t.context "引数がある場合"; {
#    z.t.it "値を返す"; { z.t.expect "a" "a"; }
#  }
#  # 結果: 失敗件数は増えない
z.t.context() {
  local REPLY
  local context=$1

  z.t.state.skip._describe
  local describe_skip=$REPLY

  if z.is.true $describe_skip; then
    z.t.log._format "    " yellow "$context"
  else
    z.t.log._format "    " green "$context"
  fi

  z.t.state.logs._add $REPLY
  z.t.state.current_idx._add "context"

  if z.is.true $describe_skip; then
    z.t.state.skip.context._set "true"
    z.t.state.skip.it._set "true"
  else
    z.t.state.skip.context._set "false"
    z.t.state.skip.it._set "false"
  fi
}

# テストスイート内のxcontext（保留扱い）
#
# $1: contextの説明
# REPLY: null
# return: null
#
# example:
#  z.t.xcontext "後で実装する場合"; {
#    z.t.it "値を返す"; { z.t.expect "a" "b"; }
#  }
#  # 結果: このcontext内の検証は保留になり、失敗件数は増えない
z.t.xcontext() {
  local REPLY
  local context=$1

  z.t.log._format "    " yellow "$context"

  z.t.state.logs._add $REPLY
  z.t.state.current_idx._add "context"
  z.t.state.skip._describe
  z.t.state.skip.context._set "true"
  z.t.state.skip.it._set "true"
}

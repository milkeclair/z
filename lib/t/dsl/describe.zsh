# テストスイートを定義する
#
# $1: 説明
# REPLY: null
# return: null
#
# example:
#  z.t.describe "My Test Suite"; {
#    z.t.it "値が一致する"; { z.t.expect 1 1; }
#  }
#  # 結果: 失敗件数は増えない
z.t.describe() {
  local REPLY
  local description=$1

  z.t.log._format "  " green "$description"

  z.t.state.logs._add $REPLY
  z.t.state.current_idx._add "describe"
  z.t.state.skip.describe._set "false"
  z.t.state.skip.context._set "false"
  z.t.state.skip.it._set "false"
}

# テストスイートをxdescribeで定義する（保留扱い）
#
# $1: 説明
# REPLY: null
# return: null
#
# example:
#  z.t.xdescribe "My Pending Test Suite"; {
#    z.t.it "後で実装する"; { z.t.expect 1 2; }
#  }
#  # 結果: このdescribe内の検証は保留になり、失敗件数は増えない
z.t.xdescribe() {
  local REPLY
  local description=$1

  z.t.log._format "  " yellow "$description"

  z.t.state.logs._add $REPLY
  z.t.state.current_idx._add "describe"
  z.t.state.skip.describe._set "true"
  z.t.state.skip.context._set "true"
  z.t.state.skip.it._set "true"
}

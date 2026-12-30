# テストスイート内のitブロック
#
# $1: itの説明
# REPLY: null
# return: null
#
# example:
#  # 通常のdescribe/context内で、失敗件数0から実行する場合
#  z.t.it "値が一致する"; { z.t.expect 1 1; }
#  # 変更後の失敗件数: 0
z.t.it() {
  local REPLY=""

  local it=$1

  z.t.state.fn_originals._restore

  z.t.state.skip._describe
  local describe_skip=$REPLY
  z.t.state.skip._context
  local context_skip=$REPLY

  z.t.state._compact
  local is_compact=$REPLY

  if z.is.true $is_compact; then
    z.t.state._tests
    local test_count=$REPLY
    if z.int.is.gt $test_count 0; then
      z.t.state._current_it_failures
      local failures=$REPLY
      if z.int.is.zero $failures; then
        z.t.state.skip._it
        z.is.false $REPLY && z.t.log.dot._success
      else
        z.t.log.dot._failure
      fi
    fi
    z.t.state.current_it_failures._reset
  fi

  if z.is.true $describe_skip || z.is.true $context_skip; then
    z.t.log._format "      " yellow "$it"
  else
    z.t.log._format "      " green "$it"
  fi

  z.t.state.logs._add $REPLY
  z.t.state.current_idx._add "it"
  z.t.state.tests._increment

  if z.is.true $describe_skip || z.is.true $context_skip; then
    z.t.state.skip.it._set "true"
    z.t.state.pendings._increment

    z.t.state._current_idx "describe"
    local d_idx=$REPLY
    z.t.state._current_idx "context"
    local c_idx=$REPLY
    z.t.state._current_idx "it"
    local i_idx=$REPLY
    z.t.state.pending_records._add "$d_idx:$c_idx:$i_idx"

    if z.is.true $is_compact; then
      z.t.log.dot._pending
    fi
  else
    z.t.state.skip.it._set "false"
  fi
}

# テストスイート内のxitブロック（保留扱い）
#
# $1: itの説明
# REPLY: null
# return: null
#
# example:
#  # 通常のdescribe/context内で実行する場合
#  z.t.xit "後で実装する"; { z.t.expect 1 2; }
#  # 結果: 検証は保留になり、失敗件数は増えない
z.t.xit() {
  local REPLY=""

  local it=$1

  z.t.state.fn_originals._restore

  z.t.state._compact
  local is_compact=$REPLY

  if z.is.true $is_compact; then
    z.t.state._tests
    local test_count=$REPLY
    if z.int.is.gt $test_count 0; then
      z.t.state._current_it_failures
      local failures=$REPLY
      if z.int.is.zero $failures; then
        z.t.state.skip._it
        z.is.false $REPLY && z.t.log.dot._success
      else
        z.t.log.dot._failure
      fi
    fi
    z.t.state.current_it_failures._reset
  fi

  z.t.log._format "      " yellow "$it"
  z.t.state.logs._add $REPLY

  z.t.state.current_idx._add "it"
  z.t.state.tests._increment
  z.t.state.pendings._increment
  z.t.state.skip.it._set "true"

  z.t.state._current_idx "describe"
  local d_idx=$REPLY
  z.t.state._current_idx "context"
  local c_idx=$REPLY
  z.t.state._current_idx "it"
  local i_idx=$REPLY
  z.t.state.pending_records._add "$d_idx:$c_idx:$i_idx"

  if z.is.true $is_compact; then
    z.t.log.dot._pending
  fi
}

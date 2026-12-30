# 要約付きですべてのログを表示する
#
# REPLY: null
# return: null
#
# example:
#  # 通常モードで、logged=false、失敗件数0の場合
#  z.t.log._show
#  # 結果: 成功の要約が表示され、z_t_states[logged]="true"になる
z.t.log._show() {
  z.t.log.show._save_counts

  z.t.log.show._should_skip && return 0

  z.t.state.logged._set "true"
  z.t.state._failures
  local failures=$REPLY

  z.t.state._compact
  if z.is.false $REPLY; then
    z.t.log.show._summary $failures
    z.t.log.show._all_log_if_enabled

    z.t.state._all_log
    z.is.true $REPLY && return 0

    z.t.log.show._failures_and_pendings
  else
    z.t.log.show._save_compact_results $failures
  fi
}

# 内部用: テスト件数をファイルへ保存する
#
# REPLY: null
# return: null
#
# example:
#  # /tmp/countが存在し、Z_TEST_COUNT_DIR=/tmp/count、Z_TEST_COUNT_IDX=1、件数が5/1/0の場合
#  z.t.log.show._save_counts
#  # /tmp/count/1_count.txtの内容: 5 1 0
z.t.log.show._save_counts() {
  local count_dir=${Z_TEST_COUNT_DIR:-}
  z.dir.exists $count_dir || return 0

  z.t.state._tests
  local tests=$REPLY
  z.t.state._failures
  local failures=$REPLY
  z.t.state._pendings
  local pendings=$REPLY

  local count_idx=${Z_TEST_COUNT_IDX:-0}
  local count_file="$count_dir/${count_idx}_count.txt"
  echo "$tests $failures $pendings" > $count_file
}

# 内部用: 簡潔表示モードの結果をファイルへ保存する
#
# $1: 失敗件数
# REPLY: null
# return: null
#
# example:
#  # /tmp/compactが存在し、Z_TEST_COMPACT_DIR=/tmp/compact、Z_TEST_COMPACT_IDX=1の場合
#  z.t.log.show._save_compact_results 2
#  # 結果: /tmp/compact/1_summary.txtと1_failure.txtが作成される
z.t.log.show._save_compact_results() {
  local failures=$1
  local compact_dir=${Z_TEST_COMPACT_DIR:-}
  z.dir.exists $compact_dir || return 0

  z.t.state._pendings
  local pendings=$REPLY

  z.int.is.zero $failures && z.int.is.zero $pendings && return 0

  local compact_idx=${Z_TEST_COMPACT_IDX:-0}
  local summary_file="$compact_dir/${compact_idx}_summary.txt"
  z.t.log.show._summary $failures > $summary_file

  if z.int.is.not.zero $failures; then
    local failure_file="$compact_dir/${compact_idx}_failure.txt"
    z.t.log.show._failures_and_pendings > $failure_file
  fi
}

# ログを省略するか確認する
#
# REPLY: null
# return: 0|1
#
# example:
#  z.t.state.logged._set true
#  z.t.log.show._should_skip
#  # return: 0
z.t.log.show._should_skip() {
  z.t.state._logged
  z.is.true $REPLY && return 0

  z.t.state._failed_only
  if z.is.true $REPLY; then
    z.t.state._failures
    z.int.is.zero $REPLY && return 0
  fi

  return 1
}

# 失敗と保留の記録を順に表示する
#
# REPLY: null
# return: null
#
# example:
#  # 失敗件数0、保留件数0の場合
#  z.t.log.show._failures_and_pendings
#  # 出力: なし
z.t.log.show._failures_and_pendings() {
  z.t.state._failures
  local failures=$REPLY
  z.t.state._pendings
  local pendings=$REPLY

  z.int.is.zero $failures && z.int.is.zero $pendings && return 0

  z.t.log.records._collect
  local sorted_records=($REPLY)

  z.arr.count $sorted_records
  z.int.is.zero $REPLY && return 0

  z.t.log.records._display ${sorted_records[@]}
}

# ログの要約を表示する
# "<file_path> <num_tests> tests <num_failures> failures <num_pendings> pendings"
#
# $1: 失敗件数
# REPLY: null
# return: null
#
# example:
#  # file_path=example_test.zsh、テスト数5、保留1の場合
#  z.t.log.show._summary 3
#  # 表示例（赤色、余白を省略）: example_test 5 tests 3 failures 1 pendings
z.t.log.show._summary() {
  local failures=$1

  z.t.state._file_path
  local display_path=${REPLY:r}
  local padded_path=$(printf "%-42s" $display_path)

  z.t.state._tests
  local tests=$REPLY
  z.t.state._pendings
  local pendings=$REPLY

  local padded_tests=$(printf "%3s" $tests)
  local padded_failures=$(printf "%2s" $failures)
  local padded_pendings=$(printf "%2s" $pendings)
  local message="$padded_path $padded_tests tests $padded_failures failures $padded_pendings pendings"

  z.int.is.zero $failures &&
    { z.str.color.green $message; } || { z.str.color.red $message; }
  z.io $REPLY
}

# all_logがtrueなら全ログを処理する
#
# REPLY: null
# return: null
#
# example:
#  z.t.state.all_log._set true
#  z_t_logs=("first" "second")
#  z.t.log.show._all_log_if_enabled
#  # 出力:
#  # first
#  # second
z.t.log.show._all_log_if_enabled() {
  z.t.state._all_log
  if z.is.true $REPLY; then
    z.t.state._logs

    for log in $REPLY; do
      z.io $log
    done
  fi
}

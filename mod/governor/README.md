# z.governor

複数のシェルで実行する処理のCPUとメモリをまとめて管理します。

```zsh
z.install.mod governor
z.governor.init cpu_per=50 memory_per=40
```

`init` は `.zshenv` に参加処理、`.zshrc` に任命処理を追加します。対象は `ZDOTDIR`、未設定ならホームです。再実行すると生成した行を更新します。次の対話シェルから有効になります。

## 操作

```zsh
z.governor.appoint cpu_per=50 memory_per=40
z.governor.join
z.governor.status
z.governor.list
z.governor.bench z.t
z.governor.dismiss
```

割合はどちらも必須で、全体を100とする整数（1〜100）です。任命済みのときは設定を維持し、現在のシェルが未参加なら参加します。設定を変えるときは解任してから任命してください。解任後も起動ファイルの設定は残ります。

新しいシェルは起動時に自動参加します。既に開いている別のシェルは `join` で参加できます。子孫は起点のシェルと同じ単位で扱います。高負荷の処理が重なると、30秒ごとに優先するシェルを交代します。

`bench` は外部コマンドと関数をサブシェルで実行し、終了コードを返します。測定同士は受付順に実行します。

## 実行環境

- Linuxではユーザーのsystemd、busctlとcgroup v2のCPU・メモリコントローラーが必要です。共有のCPUQuotaとMemoryHighを設定します。複数の高負荷処理では、優先対象を2口、ほかを各1口として後続の上限を決めます。
- macOSではシェルと子孫を追跡し、CPUとメモリの使用率を目安にtaskpolicyで優先度を調整します。

macOSでは `ps` で観測した優先度（PRI）が4以下のプロセスを初回の操作対象から外します。解除時はPIDと開始時刻を照合し、制限中に優先度を引き継いだ子も復元します。PRIは変動するため、他のツールが設定した優先度の保持は保証できません。

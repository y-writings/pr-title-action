# 作業の引き継ぎ

各リポジトリの `docs/agent-handoff.md` に確認手順を置き、README からリンクします。
この公開ファイルには記入済みの packet や非公開リンクを載せません。
profile、packet、Drive のいずれにも会話原文、秘密情報、個人情報、NSFW を保存しません。

## Repo profile

太字の 7 項目をテンプレートとして使います。以下は pr-title-action の例です。
開始時と再開時に確認し、変わり得る値はその都度取得します。

- **Base** — `gh repo view --json nameWithOwner,defaultBranchRef` で対象を確認。
  main なら `git fetch origin main` 後に `git rev-parse FETCH_HEAD` で取得した
  SHA から作業を開始します。既存 PR は base も照合します。
- **GitHub アカウント** — `gh api user --jq .login` を手元で実行し、
  依頼で許可された本人名義と一致するか確認します。記録には照合結果だけを残します。
- **レビュー** — PR 作成時と修正 push ごとに本人名義で
  `@codex please review` を投稿します。中継の条件は下記を参照してください。
- **権限** — `gh repo view --json viewerPermission` と
  `gh api repos/{owner}/{repo}/rules/branches/main` で実効権限と保護を確認し、
  依頼で許可された操作に限定します。
- **CI** — `gh pr checks <番号>` と PR の Checks でテスト、タイトル検証、
  セキュリティ検査などの最新結果を確認します。
- **同期** — [Driftline 設定](../.driftline/sync.toml) の同期元は
  y-writings/templates の main です。CONTRIBUTING、LICENSE、共通設定、
  PR テンプレート、共通 workflow、mise 基盤が対象で、README と本書は対象外です。
- **テスト** — ルートで Node.js 24 の `node --test tests/*.test.mjs` を実行します。
  lint 込みは `mise run check` です。[PR の CI](../.github/workflows/test.yaml)
  はさらに `uses: ./` で Action 自体を実行します。

[中継 workflow](../.github/workflows/request-codex-review.yml) の送信者条件を満たし、
中継が利用できる場合は、開いている PR に単独で `/codex-review` と投稿できます。
例として、workflow で許可された所有者本人からの投稿が該当します。
実行結果と本人名義の `@codex review` の投稿を確認し、未投稿なら直接依頼します。

指摘は根拠を確認し、修正したら該当スレッドにコミット SHA を返信して解決します。
範囲外の提案は Linear で別途追跡します。マージには明示の許可が必要です。
直前に `gh pr view <番号> --json baseRefName,headRefOid,reviewDecision` と PR 画面で、
最新 head の CI 成功、同じ SHA の Codex レビュー完了・指摘ゼロ、
未解決スレッドゼロ、必要な承認を確認し、保護に従って squash します。

## Task packet

Grok Bot → Dot と Dot → Grok Bot で同じ書式を使います。
送信側は Linear の対象 issue に以下を記入し、未確認と該当なしを区別します。

```text
方向・対象 issue・リポジトリ・PR：
目的・期待する結果：
対象範囲・対象外：
許可された操作・追加承認が必要な操作：
issue の完了条件・残りの検証：
PR のマージ条件・許可の有無：
設計・選択理由・決定事項：
参照版（base / head の完全 SHA、設計文書リンクと版）：
テスト（環境、再実行コマンド、期待値、結果、未検証の理由）：
未解決事項・停止条件：
次に行う具体的な一手・作業場所：
```

受信側は参照版と現状を照合し、差があれば影響を確認してから着手します。
追加説明なしで最初の一手を実行できたか、結果と不足情報を方向ごとに Linear に残します。
返送時は方向を逆にし、参照版・結果・残作業を更新します。

## 設計資料と連絡先

- 長い設計や比較は非公開の Google Drive `Agent Knowledge/design/` に置きます。
  ファイル名は `<issue ID>_<短い主題>_<設計または比較>` とし、主題と用途ごとに一つにまとめます。
- 同じ文書を更新し、冒頭に版（v1 から順に加算）、更新日、変更理由、参照 SHA を記録します。
  判断を変えた場合は旧判断と変更の理由を履歴に残します。
- Linear を索引とし、目的、決定事項、文書リンク、採用した版を更新します。
  文書からも issue へリンクします。Slack は依頼とリンク共有に限ります。
  アクセスできない場合は権限を広げず、未確認の操作を Linear に記録します。

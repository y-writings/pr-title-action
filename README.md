# pr-title-action

PR タイトルを Conventional Commits の見出し形式で検証します。
Node.js 24 で TypeScript を直接実行します。利用側に checkout や npm install は不要です。

## 既定のルール

`docs: 手順を更新`、`fix(api): 入力を検証`、`feat(api)!: 旧仕様を廃止` は有効です。
scope は任意ですが、空の括弧や scope の前後の空白は使えません。
破壊的変更を示す `!` はコロンの直前に置きます。
コロンの後には半角スペースを 1 個置き、説明を 1 行で書きます。
タイトル前後の空白と末尾の `.`・`。` は禁止です。
違反理由はまとめて表示し、長すぎる場合は実測値と上限を示します。

- `types` は許可する種類です。既定値は `build`、`chore`、`ci`、`docs`、`feat`、`fix`、
  `perf`、`refactor`、`revert`、`style`、`test` です。
  空白や `!():` を含まない名前を 1 つ以上指定します。大文字と小文字を区別します。
- `max-length` はタイトル全体の Unicode コードポイント数の上限です。
  既定値は 72 です。正の安全な整数を指定します。
- `require-scope` は scope の必須化を指定します。既定値は `false` です。

## 設定なし

各例の `<SHA>` をこの Action の完全なコミット SHA に置き換えます。
設定なしと直接指定では GitHub API を呼ばず、`permissions: {}` で動作します。

```yaml
name: PR title
on:
  pull_request:
    types: [opened, reopened, edited, synchronize]
permissions: {}
jobs:
  semantic-pr:
    runs-on: ubuntu-latest
    steps:
      - uses: y-writings/pr-title-action@<SHA>
```

## 直接指定

上のジョブのステップを置き換えます。省略したルールには既定値が適用されます。

```yaml
- uses: y-writings/pr-title-action@<SHA>
  with:
    types: |
      feat
      fix
    max-length: "80"
    require-scope: "true"
```

## 共通ワークフローとリポジトリ別の JSON

```yaml
name: PR title
on:
  pull_request:
    types: [opened, reopened, edited, synchronize]
permissions:
  contents: read
jobs:
  semantic-pr:
    runs-on: ubuntu-latest
    steps:
      - uses: y-writings/pr-title-action@<SHA>
        with:
          config-path: .github/pr-title.json
```

`config-path` を指定した場合だけ、既定の `github.token` で GitHub REST API から
ベースリポジトリの `pull_request.base.sha` にある JSON を読みます。
その PR 内の設定変更は判定に影響しません。
ルールの直接指定とは併用できません。明示した `false` も直接指定です。
ファイルの欠落、取得失敗、JSON の構文エラー、未知のキー、型や値の誤りは失敗になります。

```json
{
  "types": ["feat", "fix"],
  "max-length": 80,
  "require-scope": true
}
```

省略項目は既定値です。`{}` なら `fix: 入力を検証` は通りますが、
上の設定では scope が必要です。`fix(api): 入力を検証` に編集すると両方で通ります。

## Driftline での導入順序

1. `.github/pr-title.json` を `template` として用意します。
2. 既存の配布先には通常の同期で template が追加されないため、
   各ベースブランチに先に JSON を配置します。既定値を使う場合も `{}` が必要です。
3. 全配布先への配置後、`managed` の `00-semantic-pr-check.yaml` を
   上の共通ワークフローに切り替えます。

## 開発

Node.js 24 で `node --test tests/*.test.mjs` を実行します。
`mise run check` でリポジトリの lint も実行できます。

エージェント間で作業を引き継ぐ場合は、
[repo profile と task packet](docs/agent-handoff.md) を参照してください。

# nittei-maker（日程候補メーカー）

自然文（例：「明日から8末までの平日16時から」）から日程候補を作り、調整さん／伝助にイベントを作成する Web アプリ。
本番：https://nittei-maker.vercel.app/

## 構成

- `index.html` … 画面・パーサー・候補生成をすべて内包（ビルドなし、素の JS）
  - `parseNL(input, now)` … 自然文 → `{start, end, rules, holidayRule, usedHeijitsu, exclusions}`。`now` を渡せるのでテストで日付を固定できる
  - `normalize` / `parseWeekdays` / `parseTimes` … 全角→半角、曜日句、時刻句（「午後7時」「18時半」「朝,昼,夜」など）
    - `normalize` は「12/8」→「12月8日」、「12月8日〜25」→「12月8日から25日まで」の書き換えもする（左が「N日」のときだけ。時刻の範囲には触れない）
  - `parseNLMulti(input, now)` … 「11月平日夜、土日祝昼夜、12月平日夜」のように月の句で区切って期間ごとに `parseNL` にかける。区切りの月が1種類なら従来どおり1期間
  - `segFromParsed` → フォーム1期間ぶんの状態、`genCandidates(segs, excl)` → 候補の行（DOM に依存しない純粋関数。テスト対象）
  - 画面は「期間ブロック」（期間・曜日ごとの設定・祝日の扱い）を複数持てる。`applyNL()` が解釈結果を期間ブロックと除外日へ反映し、`regen()` がプレビューを作る。プレビューは手で編集でき、その内容がそのまま送信される
  - 祝日の扱いは「曜日どおり含める／土日と同じ（日曜の設定、日曜オフなら土曜）／除外する／個別設定」。自然文で土・日・祝が同じ条件なら「土日と同じ」になる
  - `<script>` 内の `/* ===== UI状態` より前は純粋関数だけを置く（テストはそこまでを読み込む）
  - `HOLIDAYS` … 祝日を 2026〜2027 年分だけ内蔵。2028 年以降を扱う前に追記が必要
- `api/create.js` … Vercel Serverless Function（`POST /api/create`、`{service, name, comment, candidates}` → `{url}`）
  - 調整さん：トップから CSRF トークンと Cookie を取得 → `/schedule/newEvent/create` に POST → リダイレクト先の `h=` を取得
  - 伝助：`/create` に直接 POST → 応答 HTML の `list?cd=` を取得
  - どちらも非公式のフォーム送信。失敗時は画面側でフォールバック（伝助は確認画面を開く／調整さんは候補をコピーして公式ページを開く）

## デプロイ

- GitHub `takt3bbclassic-tech/nittei-maker` の `main` に push すると Vercel（`takt3bbclassic-techs-projects/nittei-maker`）が自動で本番デプロイする（GitHub の deployments に `vercel[bot]` の Production 記録あり）。
- これまでのコミットは GitHub の Web 画面からのアップロード。
- 2026-11-30 から、このPCの git / gh の認証（`Takt-Doi`）はコラボレーター（write）として push できる。リポジトリを会社の組織へ移す話もあるので、所有者が変わったら remote URL と Vercel の連携先も確認する。

## テスト

- `node tests/run.js` … 日時解釈の回帰テスト（依存パッケージなし）。`tests/load.js` が `index.html` から純粋関数を取り出す。
- `tests/golden.json` は改修前（2026-07-22 版）の `parseNL` の出力。意図して挙動を変えたときは `tests/run.js` の `CHANGED` に理由ごと書き足す。言い回しを増やすときは `tests/phrases.js` に足して `node tests/snapshot.js > tests/golden.json` で作り直す（作り直す前に `run.js` が通っていること）。

## 既知の制約

- 「第2・4金曜日」は対応しているが、「第2・第4土曜」のように「第」を繰り返すと最後の週しか残らない。
- 「隔週」は解釈されず、毎週として扱われる。
- 対応していない言い方は、フォームやプレビューを直接編集して使う運用。
- 調整さんのイベントは一定期間アクセスがないと自動削除される（公式仕様）。

## 進め方

- ユーザーとは、ですます調で簡潔に。
- GitHub への反映はユーザーの了承を得てから。反映後は本番で動作を確認する。

# 灯りの街

サイコロで街の施設を動かし、4つの公共計画を完成させるオリジナルのパス＆プレイゲームです。React、TypeScript、Viteで構築し、GitHub Pagesへ静的公開します。

## 開発

- Node.js 24 LTS
- npm

```powershell
npm install
npm run dev
```

## 検証

```powershell
npm run test
npm run lint
npm run build
```

## 公開

`main`へのpushでGitHub Actionsがビルドし、GitHub Pagesへデプロイします。Viteの`base`は公開リポジトリ名`machikoro-web`に設定しています。

## ゲームの概要

- 2〜4人で遊び、各プレイヤーは3コインと2つの小さな施設から開始します。
- 2個のサイコロの合計で、条件に合う施設が銀行からコインを得ます。
- 手番ごとに施設を1軒建てるか、公共計画を1件進めるか、手番を終えます。
- 4つの公共計画を完成させたプレイヤーが勝利します。

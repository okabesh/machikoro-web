# 街コロ風カードゲーム

React、TypeScript、Viteで構築する、1台の端末で遊ぶパス＆プレイ型カードゲームです。静的サイトとしてGitHub Pagesに公開します。

## 開発環境

- Node.js 24 LTS
- npm

```powershell
npm install
npm run dev
```

## 検証

```powershell
npm run lint
npm run build
```

## GitHub Pages

GitHubリポジトリの **Settings → Pages → Source** は **GitHub Actions** に設定済みです。`main` ブランチへのpushでビルドとデプロイが実行されます。

Viteの`base`は、公開リポジトリ名`machikoro-web`に合わせています。

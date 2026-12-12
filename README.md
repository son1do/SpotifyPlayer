# Spotify Mini Player

Electron + React + TypeScript で構築した、Spotify 用の小型デスクトップ操作プレイヤーです。

## 主な機能

- **枠なしコンパクトウィンドウ**: 4隅角丸 UI、空き領域のドラッグで自由に移動、ウィンドウ位置を自動保存
- **常に最前面表示（Always on Top）**: ヘッダーのピンボタンでワンクリック切り替え
- **通常モード／ミニモード切り替え**: 通常の操作パネル（`356×196` / 歌詞ON時 `356×228`）と1行スリムバー（`320×74`）を切り替え
- **Spotify 再生操作**: 再生・一時停止、前の曲・次の曲、シャッフル・リピート（OFF / 全曲 / 1曲）、シークバー（ミニモードのクリックシーク対応）、音量調整（マウスホイール操作対応）・ミュート、お気に入り（いいね）登録/解除
- **再生デバイス切り替え**: トップバーのデバイス名クリックで Spotify Connect デバイスを一覧表示・切り替え
- **ジャケット連動ダイナミックカラー & テーマ**: アルバムアートから代表色を自動抽出してアクセント配色。ダーク／ライト／AMOLED の3テーマに対応
- **スムーズマーキー & 1行同期歌詞（LRCLIB）**: 長い曲名・アーティスト名を自動で横スクロール表示。LRCLIB 連携によるリアルタイム1行歌詞表示（ON/OFF 切替可能）
- **専用アプリアイコン & 可変フォント**: 専用アイコンと `Plus Jakarta Sans` + `Noto Sans JP` 可変フォント（woff2 のみ）をローカルバンドル
- **セキュアな認証（PKCE）**: Client Secret 不要の OAuth 2.0 PKCE 認証。トークンは Electron の `safeStorage` で暗号化保存し自動更新

## 前提条件

- Node.js 20 以上
- Spotify アカウント（再生制御APIの利用には **Spotify Premium** が必要です）
- Spotify Developer Dashboard で作成したアプリの **Client ID**

## Spotify アプリの準備

1. [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) を開き、**Create app** からアプリを作成します。
2. **Redirect URIs** に以下を追加して保存します。
   ```text
   http://127.0.0.1:43821/callback
   ```
3. **APIs used** で `Web API` を有効化します。
4. アプリ設定画面から **Client ID** をコピーします。

## セットアップ・起動手順

```powershell
npm install
```

> **Note**: npm 12 以降で `electron` の postinstall スクリプトがブロックされた場合は、以下を実行して Electron バイナリを取得してください。
> ```powershell
> node node_modules/electron/install.js
> ```

ビルドして起動：

```powershell
npm start
```

開発モード（Vite HMR + Electron）：

```powershell
npm run dev
```

型チェック：

```powershell
npm run typecheck
```

Windows ポータブル版 `.exe` のビルド：

```powershell
npm run dist:win
```

ビルドが完了すると `release/Spotify Mini Player-<version>-portable.exe` が生成され、インストール不要で単体実行できます。

## 環境変数（任意）

Client ID はアプリ内の設定画面から直接入力・保存できます。事前に固定したい場合は `.env.example` を `.env` にコピーして設定することも可能です。

```dotenv
SPOTIFY_CLIENT_ID=your_spotify_client_id
```

## 使い方

1. 初回起動時に表示される設定画面で **Spotify Client ID** を入力し、**Spotify でログイン** をクリックします。
2. ブラウザで Spotify の認可を許可すると、自動的にプレイヤー画面へ切り替わります。
3. 公式 Spotify アプリ等で再生を開始すると、曲情報・アートワークが同期され操作できるようになります。

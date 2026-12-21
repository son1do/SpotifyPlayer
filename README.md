# Spotify Mini Player

Electron + React + TypeScript で構築した、Spotify 用の小型デスクトップ操作プレイヤーです。

<p align="center">
  <img src="docs/screenshots/normal-dark.png" alt="Spotify Mini Player - Normal Mode" width="680" />
</p>

<p align="center">
  <a href="demo/spotify-mini-player-demo.webm">▶ デモ動画を見る（WebM / 23秒）</a>
</p>

## スクリーンショット

| フォーカス同期歌詞ポップアップ（クリックでシーク） | Vibrant テーマ（ジャケット連動カラー） |
| :---: | :---: |
| <img src="docs/screenshots/lyrics-popup.png" alt="Synced Lyrics Popup" width="380" /> | <img src="docs/screenshots/vibrant-theme.png" alt="Vibrant Theme" width="380" /> |

| フルブリード・カバーカードモード | Dynamic Island 風ミニバー（ホバー展開） |
| :---: | :---: |
| <img src="docs/screenshots/cover-mode.png" alt="Full-Bleed Cover Mode" width="380" /> | <img src="docs/screenshots/mini-island.png" alt="Dynamic Island Mini Bar" width="380" /> |

## 主な機能

- **枠なしコンパクトウィンドウ**: 4隅角丸 UI、操作要素以外のパネル全域ドラッグ（IPC フォールバックによるドラッグ抜け対策済み）で自由に移動、拡大時の画面内自動クランプ、ウィンドウ位置＆音量を自動保存
- **常に最前面表示 & クリック透過ロック**: ヘッダーのピンボタンで最前面表示を切り替え可能。ヘッダーのロックボタンまたはグローバルショートカット `Ctrl+Shift+L` でマウスクリックを背後のアプリへ透過でき、ゲームや動画視聴中の誤操作を防止（設定画面表示時は自動解除）
- **4つの表示モード（プルダウン切替） & 起動時モード選択・UI スケール**: 通常パネル（`364×204` / 歌詞ON時 `364×236`）、検索・選曲対応の大画面モード（`684×448`）、全面ジャケットのフルブリード・カバーカード（`256×292`）、ホバー展開する Dynamic Island 風カプセルミニバー（`336×66`）を、ヘッダーの共通プルダウンメニューからどのモードでもワンクリックで切り替え可能。設定画面から起動時の表示モード（前回終了時のモードを復元／通常・大画面・カバー・ミニに固定）や UI 倍率（90% / 100% / 115%）を変更可能
- **大画面モードの検索・選曲・プレイリスト追加**: 2 カラム構成の右パネルから **曲 / アルバム / アーティスト / プレイリスト** の検索（初回最大 20 件自動取得＋追加読み込み対応）、左ペインのジャケット・アーティスト名クリックによる収録曲／楽曲一覧への即ジャンプ、マイプレイリスト・プレイリスト内曲・お気に入りの曲の 50 件ページング、最近の曲（50 件）、再生キュー、高コントラスト同期歌詞をシームレスに操作し、ワンクリック再生・キュー追加・マイプレイリストへの曲追加が可能
- **Spotify 再生操作**: 再生・一時停止、前の曲・次の曲、シャッフル・リピート（OFF / 全曲 / 1曲）、波形シークバー（ホバー時刻ツールチップ対応・カバー/ミニモードのクリックシーク対応）、音量調整（マウスホイール操作・自動保存＆起動時復元対応）・ミュート、お気に入り（いいねパーティクル演出付き）、Windows タスクバー・サムネイル操作ボタン（前の曲 / 再生・一時停止 / 次の曲）
- **再生デバイス・キュー・クイック再生**: トップバーから Spotify Connect デバイス切替、再生キュー一覧、マイプレイリスト／最近再生した曲のワンクリック再生が可能
- **内蔵プレイヤー（実験的・単体再生） & 復帰時自動再接続**: Castlabs Electron（Widevine CDM）＋ Spotify Web Playback SDK により、設定画面から内蔵プレイヤーを有効化可能（アプリ自身が Spotify Connect デバイスとして接続し、本家 Spotify 未起動でも単体再生に対応。他デバイスで再生していない場合は接続完了時に自動で再生先へ切り替えるオプション付き。初回は `streaming` 権限付与のため再ログインが必要。ローカルビルド時は `castlabs-evs` による本番 VMP 署名に対応）。また、PC スリープ復帰や Wi-Fi 瞬断からのオンライン復帰を検知し、再生状態と内蔵プレイヤーを自動で再同期・再接続
- **リッチビジュアル演出 & 背景切替（7種）・4テーマ**: 背景演出を **オーロラ**（ジャケット連動メッシュ）／**宇宙**（星屑パーティクル＋流れ星）／**レイン**（雨筋＆ガラス水滴ボケ）／**ウェーブ**（シルク波形リボン）／**ネビュラ**（星雲ミスト）／**軌道**（楕円リング＆周回衛星）／**静止**（省電力グラデーション）の 7 種から選択可能。ガラス質感（独立ガラスカード・インナーハイライト・微細グレイン・スクロール上下フェードマスク）、色付きアンビエントシャドウ、再生連動ジャケット伸縮＆3Dチルト光沢＆鏡面リフレクション＆回転バイナル盤、呼吸ハロー付き再生ボタン、波形ホバーマグニフィケーション、操作時音量ツールチップ＆フローティング HUD ピル、スライディングタブピル、シマー・スケルトンローダー、ドリルダウンヒーローバナー＆アーティスト丸型ポートレート・順位番号、再生中行のライブ進捗塗り＆ミニ波形イコライザー、キュー再生中ハイライトカード、シネマティック同期歌詞フォーカス、スプリングボタン演出、ダーク／ライト／AMOLED／Vibrant の 4 テーマに対応
- **スムーズマーキー & 同期歌詞（LRCLIB）**: 長い曲名・アーティスト名を両端フェードマスク付きで自動横スクロール表示。通常モードの1行歌詞バーをクリックすると同期歌詞一覧を展開（大画面モードでは右タブで常時表示可能）。現在行を左アクセントバー＆高コントラスト文字で強調し、任意の行クリックでその位置へシーク可能（カバー/ミニモード中は歌詞非表示）
- **専用アプリアイコン & 可変フォント**: 外枠なし透過円形の「コズミック・オーロラ・オーブ」アイコン（`.exe` 本体リソース埋め込み＆Windows タスクバーピン留め対応）と、`Plus Jakarta Sans` + `Noto Sans JP` 可変フォント（woff2 のみ）をローカルバンドル
- **アプリ内アップデート確認**: 起動時および設定画面から GitHub Releases の最新バージョンを確認し、新リリースがあれば通知バッジ＆ダウンロードリンクを表示
- **セキュアな認証（PKCE） & 署名・認証ヘルス表示**: Client Secret 不要の OAuth 2.0 PKCE 認証。Client ID 入力欄はデフォルトマスク表示。トークンは Electron の `safeStorage` で暗号化保存し自動更新。設定画面に VMP 署名残日数・Spotify 認証状態・Client ID 状態を表示し、期限切れ・残り 30 日以内・認証失効時はヘッダーの設定ボタンに警告ドットで通知

## 前提条件

- Node.js 20 以上（推奨: 22）
- Spotify アカウント（再生制御APIの利用には **Spotify Premium** が必要です）
- Spotify Developer Dashboard で作成したアプリの **Client ID**

## Spotify アプリの準備

1. [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) を開き、**Create app** からアプリを作成します。
2. **Redirect URIs** に以下を追加して保存します。
   ```text
   http://127.0.0.1:43821/callback
   ```
3. 画面に **APIs used** の選択欄が表示される場合は `Web API`（および `Web Playback SDK`）を有効化します（※最新の Dashboard UI では個別チェックボックスが廃止され、そのまま利用できます）。
4. アプリ設定画面から **Client ID** をコピーします。

## セットアップ・起動手順

```powershell
npm install --allow-remote=all
```

> **Note**: npm 12 以降でリモートパッケージ（Castlabs Electron）の取得や `electron` の postinstall スクリプトがブロックされた場合は、`--allow-remote=all` を付与してインストールし、必要に応じて以下を実行して Electron バイナリを取得してください。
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

自動テスト（Vitest・ユニット／コンポーネント／回帰テスト）：

```powershell
npm test
# ウォッチモード
npm run test:watch
```

署名・認証・環境の有効期限チェック（`vmp-meta.json` / `verify-pkg` / ローカル設定）：

```powershell
npm run check:expiry
```

Windows ポータブル版 `.exe` のビルド：

```powershell
npm run dist:win
```

Windows インストーラー版（NSIS）のビルド：

```powershell
npm run dist:win:installer
```

ポータブル版・インストーラー版の両方を一括ビルド：

```powershell
npm run dist:win:all
```

ビルドが完了すると `release/` 配下に以下が生成されます：
- `Spotify Mini Player-<version>-portable.exe`（インストール不要の単体実行版）
- `Spotify Mini Player-<version>-setup.exe`（スタートメニュー／デスクトップショートカット作成対応インストーラー）

### 内蔵プレイヤー（単体再生）の Widevine VMP 署名（castLabs EVS）

Spotify Web Playback SDK で単体再生を行う場合、Spotify の DRM ライセンスサーバーが本番 VMP 署名を要求するため、`castlabs-evs`（Python 3）による VMP 署名が必要です。

1. `castlabs-evs` をインストールしてアカウントを作成（無料・初回のみ）：
   ```powershell
   python -m pip install --upgrade castlabs-evs
   npm run evs:signup
   ```
2. 開発起動（`npm start` / `npm run dev`）用にローカル Electron バイナリへ署名：
   ```powershell
   npm run evs:sign:dev
   ```
3. `.exe` ビルド時（`npm run dist:win:all`）は `build/evs-sign.js`（`afterSign` フック）がアイコン埋め込み後に自動的に VMP 署名を適用し、署名の有効期限メタデータを `resources/vmp-meta.json` へ記録します。CI（GitHub Releases）では `SKIP_EVS_SIGN=1` および `CI=true` により VMP 未署名のまま公開され、内蔵プレイヤー設定もデフォルト OFF のため、単体再生を使う場合は手元で EVS 署名付きビルドを行い、設定画面から「内蔵プレイヤー（単体再生・実験的）」を ON にしてください。

### GitHub Actions 自動化 & GitHub Releases 自動公開

- **CI 検証（`.github/workflows/ci.yml`）**: `main` への push・PR 時に `typecheck` / `test` / `build` を自動実行（失敗時は任意で Discord 通知）。
- **CI 自動修復（`.github/workflows/ci-autofix.yml`）**: `CI` 失敗時に Gemini が原因解析・最小修正・全検証再実行を行い、通過した場合のみ修復 PR を作成してレビュー依頼。
- **Dependabot（`.github/dependabot.yml` / `dependabot-auto-merge.yml`）**: 毎日 09:00 JST・3 日間クールダウンで npm / GitHub Actions の minor・patch 更新をグループ化し、CI 通過後に自動マージ。
- **セキュリティスキャン（`secret-scan.yml` / `codeql.yml` / `dependency-review.yml`）**: Gitleaks によるシークレット漏洩検知、CodeQL 静的解析、PR 時の高深刻度脆弱性ブロックを自動実行。
- **タグ指定リリース（`.github/workflows/release-on-tag.yml`）**: `v*` タグの push または手動実行で Windows ポータブル版・インストーラー版をビルドし、`.github/release.yml` のカテゴリ分類付きで GitHub Releases へ公開・上書き添付します。
- **週 1 自動リリース（`.github/workflows/weekly-release.yml`）**: 毎週月曜 12:37 JST（予備: 18:37 JST）に前回タグ以降の更新有無を確認し、変更がある場合のみパッチバージョンを自動更新して保護ブランチ対応のリリース PR（Auto-Merge）を作成、タグ push と GitHub Releases 公開まで完走します（手動 `force` 実行も可）。
- **任意のリポジトリ Secrets / Variables**:
  - Secret `GEMINI_API_KEY`: CI 自動修復（`ci-autofix.yml`）を有効化
  - Secret `DISCORD_CI_WEBHOOK_URL`: CI 失敗・シークレット検知時の Discord 通知を有効化
  - Variable `AUTOFIX_REVIEWER` / `GEMINI_AUTOFIX_MODEL`: 自動修復 PR のレビュアーおよび使用モデルのカスタマイズ

```powershell
git tag v0.1.0
git push origin v0.1.0
```

## 環境変数（任意）

Client ID はアプリ内の設定画面から直接入力・保存できます。事前に固定したい場合は `.env.example` を `.env` にコピーして設定することも可能です。

```dotenv
SPOTIFY_CLIENT_ID=your_spotify_client_id
```

## 使い方

1. 初回起動時に表示される設定画面で **Spotify Client ID** を入力し、**Spotify でログイン** をクリックします。
2. ブラウザで Spotify の認可を許可すると、自動的にプレイヤー画面へ切り替わります。
3. 公式 Spotify アプリ等で再生を開始するか、設定画面から **内蔵プレイヤー（単体再生）** を有効にすると、曲情報・アートワークが同期され操作できるようになります。
4. ヘッダー左のデバイスボタンから再生先を切り替え、ヘッダーのモードプルダウンから通常／大画面／カバー／ミニモードを自由に切り替えられます。

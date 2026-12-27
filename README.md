# 童遊台灣 Taiwan Kids Finder

專為台灣爸媽打造的 **行動裝置優先（Mobile-First）親子景點探索網站**。  
採用 **「零付費 API」雙層靜態資料架構**，透過 **GitHub Actions** 每月自動同步免費政府 Open Data，並在建置階段與人工精選高星等／媒體背書資料合併，透過 **Cloudflare Workers（Static Assets）** 全球邊緣節點極速載入。

---

## 核心特色

- **零付費 API 設計**：前端與 Cloudflare Worker 執行期完全不呼叫 Google Places API 或付費地圖服務；地圖採用免費開源的 **Leaflet + OpenStreetMap + MarkerCluster**，卡片內建一鍵直達 Google 地圖最新評價與導航連結。
- **雙層資料融合**：
  - `data/spots-gov.json`：每月 1 日自動整合 **交通部觀光署 Dataset 7777**、**臺北旅遊網 Open API** 與 **TDX ScenicSpot V2**（未設 TDX 金鑰會自動優雅降級略過），自動篩選親子關鍵字並做 100 公尺內去重。
  - `data/spots-curated.json`：獨立維護高星等（4.0★+）與媒體報導背書景點（預載 41 筆台灣北中南東與離島精選親子點，含室內球池樂園與特色共融公園）。
- **爸媽實用快篩**：支援縣市、景點分類、依定位距離排序、`Google 4.0★ 以上`、`有媒體報導背書`、雨天備案、免費入園、推車友善、有哺乳室、好停車與適齡篩選（0-3歲 / 3-6歲 / 7歲+）。
- **口袋名單與社群回報**：`localStorage` 收藏口袋名單（可一鍵複製 LINE 出遊清單），並內建 GitHub Issue 模板方便審核擴充精選清單。

---

## 一、本機啟動與開發

前置需求：Node.js 20 或 22 以上版本。

```bash
# 1. 安裝相依套件
npm install

# 2. 啟動本機開發伺服器（自動在記憶體合併 curated + gov 資料）
npm run dev
```

啟動後打開終端機顯示的網址（預設 `http://localhost:5173`）即可即時預覽。

### 其他常用指令

```bash
# 手動執行政府 Open Data 同步（無 TDX 金鑰也能執行）
npm run sync:gov

# 測試雙層資料合併並輸出 dist/data/spots.json
npm run catalog:merge

# TypeScript 型別檢查與正式版打包
npm run typecheck
npm run build
```

---

## 二、GitHub + Cloudflare Workers 自動部署設定（新手教學）

只要在 GitHub 儲存庫設定兩個 Cloudflare Secrets，之後每次推送到 `main` 分支，或是每月 1 日自動更新政府資料時，都會自動完成部署！

### 步驟 1：取得 Cloudflare Account ID 與 API Token
1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/)。
2. 在右側欄找到並複製 **Account ID**。
3. 前往 **My Profile → API Tokens → Create Token**，選擇 **Edit Cloudflare Workers** 範本建立並複製 Token。

### 步驟 2：填入 GitHub Repository Secrets
前往你的 GitHub 專案頁面 → **Settings → Secrets and variables → Actions → New repository secret**，新增以下項目：

| Secret 名稱 | 是否必填 | 說明 |
| :--- | :---: | :--- |
| `CLOUDFLARE_API_TOKEN` | **必填** | 用於自動部署至 Cloudflare Workers |
| `CLOUDFLARE_ACCOUNT_ID` | **必填** | 你的 Cloudflare 帳號 ID |
| `TDX_CLIENT_ID` | 選填 | TDX 運輸資料流通服務平臺 Client ID（未填會自動略過不報錯） |
| `TDX_CLIENT_SECRET` | 選填 | TDX 運輸資料流通服務平臺 Client Secret |

設定完成後，推送程式碼至 `main` 分支，或在 GitHub 的 **Actions** 分頁點選 **Deploy to Cloudflare Workers → Run workflow** 即可上線。

### 手動觸發政府資料同步
前往 GitHub 的 **Actions → Monthly Sync Government Open Data → Run workflow**，腳本會自動抓取最新政府資料、去重清洗、若資料有變動則自動 commit 並觸發重新部署。

### （選填）啟用「一鍵更新 Google 評分與評論」
平時瀏覽網站完全不消耗任何 Google API 額度；若想讓使用者點擊「更新評分」或「一鍵更新 Google 評分與評論」時能即時載入最新星等、營業狀態與 5 則真實遊客評論（含 6 小時 Cloudflare 邊緣快取 + 24 小時瀏覽器快取節流）：
1. 前往 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → 點進 **`taiwan-kids-finder`**。
2. 切換到 **Settings → Variables and Secrets → Add**。
3. Type 選擇 **Secret**，Variable name 填入 `GOOGLE_MAPS_API_KEY`，Value 貼上您原有的 Google Places API Key，按下 **Deploy** 立即生效！

---

## 三、如何快速擴充 `data/spots-curated.json`

當收到使用者透過「推薦好去處」建立的 GitHub Issue，或您想新增新的高星等／媒體背書景點時，只需編輯 [`data/spots-curated.json`](data/spots-curated.json)，在 `spots` 陣列中貼上一筆新物件即可：

```json
{
  "id": "curated-your-new-spot",
  "name": "景點完整名稱",
  "city": "臺北市",
  "district": "信義區",
  "category": "室內球池/親子館",
  "address": "臺北市信義區松壽路XX號",
  "lat": 25.0355,
  "lng": 121.5675,
  "openTime": "11:00–21:00",
  "ticketInfo": "兒童票 NT$450、大人陪同 NT$150",
  "description": "簡短介紹此景點的親子亮點、冷氣或停車特色。",
  "imageUrl": "",
  "source": "curated",
  "rating": 4.6,
  "reviewCount": 1250,
  "ratingUpdatedAt": "2026-12",
  "endorsements": [
    {
      "media": "親子天下",
      "title": "報導標題",
      "url": "https://example.com/article"
    }
  ],
  "tags": [
    "室內冷氣",
    "雨天備案",
    "推車友善",
    "有哺乳室",
    "附停車場",
    "適合0-3歲",
    "適合4-8歲"
  ]
}
```

### 欄位小提示
- **`category` 僅支援 5 種標準值**：`共融公園`、`遊樂園`、`動物園/農場`、`博物館/科教館`、`室內球池/親子館`。
- **常用 `tags`**：`室內冷氣`、`雨天備案`、`免費入園`、`推車友善`、`有哺乳室`、`附停車場`、`適合0-3歲`、`適合4-8歲`、`適合9歲以上`。
- **`imageUrl` 可留空 `""`**：沒有照片網址時，前端會自動呈現該分類專屬的高質感漸層插畫卡片；若該景點與 `spots-gov.json` 同名或相距 100 公尺內，建置時也會自動補上政府官方照片！
- 修改完成並 push 至 `main` 分支，約 1 分鐘內 Cloudflare Workers 就會自動更新完成。

---

## 專案結構

```text
taiwan-kids-finder/
├── .github/
│   ├── ISSUE_TEMPLATE/        # 推薦景點 / 回報更新 Issue 表單
│   └── workflows/             # 自動部署 (deploy.yml) 與每月資料同步 (sync-data.yml)
├── data/
│   ├── spots-curated.json     # 精選背書與評分層（人工維護，內建 41 筆）
│   └── spots-gov.json         # 政府 Open Data 基礎層（自動同步）
├── public/                    # _headers、favicon.svg、og-cover.svg
├── scripts/
│   ├── sync-gov-data.mjs      # 同步觀光署 7777 / 臺北旅遊網 / TDX + 篩選去重
│   └── merge-catalog.mjs      # Build-Time 合併兩層資料與權重排序
├── src/                       # React + TypeScript + Tailwind CSS + Leaflet 前端
├── worker.js                  # Cloudflare Worker 靜態資產與 JSON 快取標頭控制
├── wrangler.toml              # Cloudflare Workers 部署設定
└── vite.config.ts             # Vite + Build-Time Static Catalog 外掛
```

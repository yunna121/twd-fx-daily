# 用真實瀏覽器抓 Bloomberg USD/JPY

`scrape-usdjpy.js` 用 Playwright + stealth 外掛驅動真的 Chromium，帶完整瀏覽器指紋去載入
[USDJPY:CUR](https://www.bloomberg.com/quote/USDJPY:CUR)，讀出 **Open** 與 **Prev Close**，
累積寫進 `data/usdjpy.json`。

## 為什麼純網頁做不到

Bloomberg 在**伺服器端**判斷請求來源。`fetch()`、`curl`、公用 CORS 代理（allorigins /
corsproxy / r.jina.ai）一律回 CAPTCHA 頁：

```
Bloomberg - Are you a robot?
We've detected unusual activity from your computer network
```

看板頁面上那個 `div.snapshotDetail_detail__Ooksc` 選不到，不是選擇器寫錯——是頁面根本沒載到。
另外那串 `__Ooksc` 是 build 產生的雜湊，每次改版都會變，不能當定位依據；本程式改用
**欄位標題文字**（Open / Prev Close）往上找容器再取數字，結構穩定得多。

## 安裝與執行

```bash
npm init -y
npm i playwright-extra puppeteer-extra-plugin-stealth playwright
npx playwright install chromium

node scrape-usdjpy.js            # 抓一次
HEADFUL=1 node scrape-usdjpy.js  # 開視窗看它在做什麼（第一次建議）
```

成功時輸出：

```json
{
  "date": "2026-09-02",
  "pair": "USDJPY",
  "open": 160.17,
  "prevClose": 160.18,
  "source": "bloomberg.com/quote/USDJPY:CUR",
  "fetchedAt": "2026-09-02T00:31:00.000Z"
}
```

## 如果還是被擋

依序試：

1. `HEADFUL=1` 跑一次，**手動點過 CAPTCHA**，然後把 `launch` 改成
   `launchPersistentContext('./.userdata', {...})` 保留 cookie，之後就不用再驗證。
2. 從**住宅網路**跑（家用 IP 比機房 IP 不容易被擋）。GitHub Actions 的 IP 幾乎必被擋，
   所以雲端排程這條路實務上不太可行。
3. 接受 ECB 官方收盤（看板現在的預設值），與 Bloomberg Open 差約 0.01。

## 接回看板

抓到的 `data/usdjpy.json` 可以讓 `index.html` 直接讀取，取代 ECB：

```js
const r = await fetch('./data/usdjpy.json');
const hist = await r.json();
series.USDJPY = hist.map(h => ({ d: h.date, v: h.open }));
sources.USDJPY = 'Bloomberg Open';
```

要我把這段接進看板，說一聲。

## 授權提醒

Bloomberg 的服務條款禁止自動化取用其網站內容。這支程式是給你自行評估與個人使用，
不保證成功率，也不建議用於商業或大量請求。

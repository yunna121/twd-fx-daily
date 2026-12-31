# twd-fx-daily

每日收盤匯率看板 — 美兌台幣、日兌台幣、美兌日元，橫向月曆式表格（欄＝1~31 日，列＝幣別，最右為月平均）。

![grid](docs/screenshot.png)

## 開啟方式

不需安裝、不需建置。

```
git clone https://github.com/yunna121/twd-fx-daily.git
cd twd-fx-daily
open index.html          # macOS
# 或 start index.html    # Windows
```

也可開啟 GitHub Pages（Settings → Pages → Source: `main` / root），用網址直接使用。

## 資料來源

| 幣別 | 來源 | 取值 |
|---|---|---|
| 美兌台幣 USD/TWD | [中央銀行 銀行間收盤匯率](https://www.cbc.gov.tw/tw/lp-645-1.html) | 每日收盤 |
| 日兌台幣 JPY/TWD | [臺灣銀行 歷史匯率](https://rate.bot.com.tw/xrt/quote/2026-08/JPY) | 每日 **Spot Rate Buying（即期買入）** |
| 美兌日元 USD/JPY | ECB 官方每日參考匯率（frankfurter.dev） | 每日收盤 |

Bloomberg [USDJPY:CUR](https://www.bloomberg.com/quote/USDJPY:CUR) 仍會嘗試抓取一次；成功則覆蓋當日 USD/JPY，失敗則沿用 ECB 值。

## 已知限制

- **Bloomberg 無法穩定自動抓取。** 該站有防爬與登入牆，且不允許其他網站讀取其內容（CORS）。純前端只能透過公用 CORS 代理繞道，成功率不穩。頁面提供手動輸入欄位可覆蓋當日收盤價。
- **央行頁面只提供最近一個月**的銀行間收盤匯率，較早的美元收盤需另尋來源或靠本機每日累積。
- 台銀與央行網站均不開放跨網域讀取，本專案透過公用代理（allorigins / corsproxy / r.jina.ai）輪替請求；代理不穩時會抓取失敗，「抓取紀錄」區塊會顯示是哪一步失敗。
- 資料存在瀏覽器 `localStorage`（key `fx.dash.v3`），每日只自動抓取一次；按「重新抓取」可強制更新。

## 資料校驗

解析後會做兩層檢查：

1. 台銀日圓四欄大小關係恆為 現金買入 < 即期買入 < 即期賣出 < 現金賣出，因此以**排序取第二小值**定位即期買入，不依賴欄位索引，頁面版型變動不會抓錯欄。另外台銀會省略小數尾數（`0.2` 而非 `0.2000`），解析接受 1~5 位小數。
2. 新點位若偏離前一交易日超過 4%，判定為解析錯誤，丟棄並記入抓取紀錄，不覆蓋既有正確值。

## 匯出

「下載 CSV」輸出與畫面相同的橫向格式（含 BOM，Excel 開啟不亂碼）。

## 想要真正的每日自動存檔？

純前端做不到定時抓取。可加一支 GitHub Actions 排程工作，每日呼叫來源並把結果 commit 成 `data/YYYY-MM.json`，前端改讀該檔案即可脫離代理與 CORS 限制。

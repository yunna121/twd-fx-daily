/**
 * scrape-usdjpy.js — 用真實瀏覽器抓 Bloomberg USD/JPY 的 Open 價
 *
 * 為什麼要這樣做：
 *   Bloomberg 在伺服器端擋掉所有非瀏覽器請求（fetch / curl / CORS 代理一律回 CAPTCHA）。
 *   唯一可行的方式是驅動一個真的瀏覽器引擎，帶完整指紋去載入頁面。
 *
 * 安裝：
 *   npm init -y
 *   npm i playwright-extra puppeteer-extra-plugin-stealth playwright
 *   npx playwright install chromium
 *
 * 執行：
 *   node scrape-usdjpy.js              # 印出結果並寫入 data/usdjpy.json
 *   HEADFUL=1 node scrape-usdjpy.js    # 顯示視窗（第一次除錯建議開）
 *
 * 注意：Bloomberg 的服務條款禁止自動化取用。這支程式是給你自用評估的，
 *      成功率不保證，CAPTCHA 出現時會直接失敗並回報。
 */

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-extra');
const stealth = require('puppeteer-extra-plugin-stealth')();

chromium.use(stealth);

const URL = 'https://www.bloomberg.com/quote/USDJPY:CUR';
const OUT = path.join(__dirname, 'data', 'usdjpy.json');

// Bloomberg 的 class 名是每次改版都會變的雜湊（snapshotDetail_detail__Ooksc），
// 不能當定位依據。改用「欄位標題文字」找到它旁邊的數值 — 這個結構穩定得多。
async function readField(page, label) {
  return page.evaluate((wanted) => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim().toUpperCase();
    // 找出所有文字剛好等於標題的元素，往上找共同容器，再取容器內的數字
    const all = Array.from(document.querySelectorAll('div,span,section,dt,dd,td,th'));
    for (const el of all) {
      if (norm(el.textContent) !== wanted) continue;
      let node = el;
      for (let up = 0; up < 4 && node; up++) {
        node = node.parentElement;
        if (!node) break;
        const text = norm(node.textContent).replace(wanted, '');
        const m = text.match(/(\d{1,3}(?:,\d{3})*\.\d{2,4})/);
        if (m) return m[1].replace(/,/g, '');
      }
    }
    return null;
  }, label.toUpperCase());
}

async function main() {
  const browser = await chromium.launch({
    headless: !process.env.HEADFUL,
    args: ['--disable-blink-features=AutomationControlled']
  });

  const context = await browser.newContext({
    locale: 'en-US',
    timezoneId: 'Asia/Taipei',
    viewport: { width: 1440, height: 900 },
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36',
    extraHTTPHeaders: {
      'Accept-Language': 'en-US,en;q=0.9',
      'Upgrade-Insecure-Requests': '1'
    }
  });

  const page = await context.newPage();

  try {
    await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 45000 });

    // 先判斷有沒有被丟到 CAPTCHA 牆
    const title = await page.title();
    const body = (await page.textContent('body').catch(() => '')) || '';
    if (/are you a robot|unusual activity|captcha/i.test(title + body)) {
      throw new Error(
        'Bloomberg 回了 CAPTCHA 牆。可嘗試：HEADFUL=1 手動過一次驗證後改用 ' +
        'launchPersistentContext 保留 cookie；或改用其他資料來源。'
      );
    }

    // 報價區塊是前端渲染的，等數字出現再讀
    await page.waitForFunction(
      () => /\d{2,3}\.\d{2,4}/.test(document.body.innerText),
      { timeout: 20000 }
    );
    await page.waitForTimeout(1200);

    const open = await readField(page, 'Open');
    const prevClose = await readField(page, 'Prev Close');

    if (!open && !prevClose) {
      // 最後手段：整頁文字裡找 Open 後面最近的數字
      const raw = await page.textContent('body');
      const m = raw.match(/OPEN[\s\S]{0,60}?(\d{2,3}\.\d{2,4})/i);
      if (!m) throw new Error('頁面載入成功但找不到 Open 欄位，結構可能已改版');
      var fallback = m[1];
    }

    const result = {
      date: new Date().toISOString().slice(0, 10),
      pair: 'USDJPY',
      open: Number(open || (typeof fallback !== 'undefined' ? fallback : null)),
      prevClose: prevClose ? Number(prevClose) : null,
      source: 'bloomberg.com/quote/USDJPY:CUR',
      fetchedAt: new Date().toISOString()
    };

    // 累積成陣列，同日覆蓋
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    let history = [];
    if (fs.existsSync(OUT)) {
      try { history = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch (e) {}
    }
    history = history.filter((h) => h.date !== result.date).concat([result]);
    history.sort((a, b) => (a.date < b.date ? -1 : 1));
    fs.writeFileSync(OUT, JSON.stringify(history, null, 2) + '\n');

    console.log(JSON.stringify(result, null, 2));
    console.log(`已寫入 ${OUT}（共 ${history.length} 筆）`);
  } catch (err) {
    console.error('抓取失敗：' + err.message);
    if (process.env.HEADFUL) {
      console.error('視窗保留 30 秒供你觀察…');
      await page.waitForTimeout(30000);
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main();

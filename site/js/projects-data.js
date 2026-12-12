/**
 * Everything the 更多專案 page (projects/index.html) shows, in one place. js/projects.js only lays it out.
 *
 * Each project lists its ways in (`get`). The page picks the one that fits the visitor's device and browser
 * (see FIT in js/projects.js) as the big button and tucks the rest under 其他平台.
 *
 *   kind   what it is: web · ios · android · mac (a downloaded Mac app) · mac-safari (a Mac app that adds a
 *          Safari extension) · mac-store (Mac App Store) · windows · chrome (Chrome Web Store) ·
 *          chrome-zip (an unpacked Chrome extension from GitHub) · brew / cmd (a command to copy) · site
 *   url    the link. `null` with `soon: true` shows the platform as 即將推出 and links nowhere.
 *   soon   true while a listing is still in review. When it goes live: fill in `url`, delete `soon`.
 *
 * Every link here was checked against the project's README, store listing or repo homepage (2026-12-12).
 * Media lives in assets/projects/: <id>-1040.webp and <id>-560.webp, 16:10, or <id>.mp4 + <id>-poster.webp.
 */

export const GROUPS = [
  {
    id: 'mine',
    title: { zh: '推薦給大家用', en: 'Made for everyone' },
    lead: { zh: '自己做的工具和 App，打開就能用。', en: 'Tools and apps I built myself. Open one and go.' },
  },
  {
    id: 'oss',
    title: { zh: '參與的開源專案', en: 'Open source I work on' },
    lead: {
      zh: '朋友或團隊發起、我也一起寫程式的專案。',
      en: 'Projects started by friends or teams, where I write code too.',
    },
  },
  {
    id: 'more',
    title: { zh: '其他作品', en: 'Other work' },
    lead: { zh: '幫學校單位、老師和朋友做的網站。', en: 'Websites made for university offices, teachers and friends.' },
  },
];

export const PROJECTS = [
  // ── 推薦給大家用 ──────────────────────────────────────────────────────────
  {
    id: 'inkspool',
    group: 'mine',
    name: { zh: '墨軸 Inkspool', en: 'Inkspool' },
    line: {
      zh: '把錄音和簡報丟進去，拿回一份圖文並茂、可以分享的紀錄。',
      en: 'Drop in a recording and slides, and get back an illustrated record worth sharing.',
    },
    media: { img: 'inkspool', alt: { zh: '墨軸首頁：一個上傳按鈕，下方是幾份做好的紀錄', en: 'Inkspool home: one upload button above a few finished records' } },
    get: [{ kind: 'web', url: 'https://inkspool.app' }],
    repo: 'https://github.com/ncchen99/inkspool',
  },
  {
    id: 'coffee',
    group: 'mine',
    name: { zh: '台南咖啡口袋', en: 'Coffee Pocket' },
    line: {
      zh: '用「有插座」「不限時」這類標籤找台南的咖啡廳，喜歡的收進口袋名單。',
      en: 'Find cafés in Tainan by tags like “has sockets” or “no time limit”, and keep a shortlist.',
    },
    media: { video: 'coffee', alt: { zh: '在地圖上點選台南咖啡廳，看店家標籤和評論', en: 'Picking Tainan cafés on a map to see their tags and reviews' } },
    get: [{ kind: 'web', url: 'https://tainan-cafe.web.app/' }],
    repo: 'https://github.com/ncchen99/Coffee-Pocket',
  },
  {
    id: 'skills',
    group: 'mine',
    name: { zh: 'Agent Skills', en: 'Agent Skills' },
    line: {
      zh: '給 Claude Code 這類 AI 助理裝的技能包，裝好後提到相關的事就會自己用上。',
      en: 'Skill packs for AI assistants such as Claude Code. Once installed, they load when the task comes up.',
    },
    media: { img: 'skills', alt: { zh: '用 Recording to Meeting Notes 整理出的讀書會紀錄範例', en: 'A sample book-club record made with Recording to Meeting Notes' } },
    skills: [
      {
        name: 'Recording to Meeting Notes',
        line: {
          zh: '把錄音、照片和簡報整理成對過逐字稿、可以分享的會議或活動紀錄。',
          en: 'Turns a recording, photos and slides into a shareable record, checked line by line against the transcript.',
        },
        cmd: 'npx skills add ncchen99/recording-to-meeting-notes',
        repo: 'https://github.com/ncchen99/recording-to-meeting-notes',
      },
      {
        name: 'ZH-TW Writing',
        line: {
          zh: '讓 Claude 寫出台灣人讀起來順的繁體中文，避開 AI 腔和翻譯腔。',
          en: 'Helps Claude write Traditional Chinese that reads naturally to people in Taiwan.',
        },
        cmd: 'npx skills add ncchen99/zh-tw-writing',
        repo: 'https://github.com/ncchen99/zh-tw-writing',
      },
    ],
  },
  {
    id: 'ncku-evaluator',
    group: 'mine',
    name: { zh: '成大選課評價 NCKU Evaluator', en: 'NCKU Evaluator' },
    line: {
      zh: '在成大選課系統的課程列表上，直接顯示 NCKU Hub 的課程評價和 UR School 的老師評分。',
      en: 'Shows NCKU Hub course reviews and UR School teacher ratings right in NCKU’s course list.',
    },
    media: { img: 'ncku-evaluator', alt: { zh: '成大課程列表，每門課下方有收穫、涼度、甜度', en: 'NCKU course list with ratings under each course' } },
    get: [
      // In review at the Chrome Web Store. When it is live: url 'https://chromewebstore.google.com/detail/bidfkceicbigleonnahhoocikeconckd'.
      { kind: 'chrome', url: null, soon: true },
      { kind: 'chrome-zip', url: 'https://github.com/ncchen99/NCKU-Evaluator/releases/latest' },
    ],
    repo: 'https://github.com/ncchen99/NCKU-Evaluator',
  },
  {
    id: 'pickfit',
    group: 'mine',
    name: { zh: 'pickfit', en: 'pickfit' },
    line: {
      zh: '推薦軟體之前，先在沙盒裡裝起來測過，再交給你真的能用的步驟。',
      en: 'Installs and tests software in a sandbox before recommending it, then hands you the steps that worked.',
    },
    media: { img: 'pickfit', alt: { zh: 'pickfit：推薦的軟體先試過了', en: 'pickfit: every tool, tested first' } },
    get: [
      { kind: 'web', url: 'https://pickfit.app' },
      { kind: 'site', url: 'https://pickfit.app/agents', label: { zh: '接上你的 AI 助理（MCP）', en: 'Connect your agent (MCP)' } },
    ],
    repo: 'https://github.com/ncchen99/pickfit',
  },
  {
    id: 'zplit',
    group: 'mine',
    name: { zh: 'Zplit 分帳', en: 'Zplit' },
    line: {
      zh: '跟固定的朋友圈長期分帳，誰該付誰自動算好。',
      en: 'Split costs with the same friends over time. It works out who owes whom.',
    },
    media: { video: 'zplit', alt: { zh: '在 Zplit 群組裡新增一筆帳', en: 'Adding an expense to a Zplit group' } },
    get: [{ kind: 'web', url: 'https://zplit.web.app' }],
    repo: 'https://github.com/ncchen99/Zplit',
  },
  {
    id: 'tuckin',
    group: 'mine',
    name: { zh: 'Tuckin 學生聚餐', en: 'Tuckin' },
    line: {
      zh: '每週預約一個聚餐時段，系統幫你和其他學生分組，一起吃飯認識新朋友。',
      en: 'Book a dinner slot each week and get grouped with other students to eat together.',
    },
    media: { img: 'tuckin', alt: { zh: 'Tuckin App 的三個畫面', en: 'Three screens from the Tuckin app' } },
    get: [
      { kind: 'ios', url: 'https://apps.apple.com/tw/app/tuckin/id6751713165' },
      { kind: 'android', url: 'https://play.google.com/store/apps/details?id=com.tuckin.app' },
    ],
    repo: 'https://github.com/ncchen99/Tuckin',
  },
  {
    id: 'safevault',
    group: 'mine',
    name: { zh: 'Safe Vault 安全金庫', en: 'Safe Vault' },
    line: {
      zh: '免費的密碼管理器，端對端加密，可以跨裝置同步。',
      en: 'A free password manager with end-to-end encryption that syncs across devices.',
    },
    media: { img: 'safevault', alt: { zh: 'Safe Vault 桌面版的金庫總覽', en: 'Safe Vault’s vault overview on desktop' } },
    get: [{ kind: 'web', url: 'https://5afevault.web.app/' }],
    repo: 'https://github.com/ncchen99/Safe-Vault',
  },
  {
    id: 'zipl',
    group: 'mine',
    name: { zh: 'Zipl 短網址', en: 'Zipl' },
    line: {
      zh: '貼上網址、按 Enter，短網址就已經複製好了。',
      en: 'Paste a link, press Enter, and the short link is already copied.',
    },
    note: { zh: '第一次使用要輸入通行碼', en: 'Asks for a passcode the first time' },
    media: { img: 'zipl', alt: { zh: 'Zipl 縮好網址後的畫面', en: 'Zipl after shortening a link' } },
    get: [{ kind: 'web', url: 'https://zipl.pages.dev/' }],
    repo: 'https://github.com/ncchen99/Zipl',
  },
  {
    id: 'kalima',
    group: 'mine',
    name: { zh: 'Kalima 阿拉伯語教室', en: 'Kalima' },
    line: {
      zh: 'AI 幫你做阿拉伯語單字卡，開一間教室把連結傳出去，拿到的人不用註冊就能聽發音。',
      en: 'AI-made Arabic flashcards in rooms you share by link. Anyone with the link can listen, no sign-up.',
    },
    media: { img: 'kalima', alt: { zh: 'Kalima 的歡迎畫面、教室和單字卡', en: 'Kalima’s welcome screen, a room and a flashcard' } },
    get: [{ kind: 'web', url: 'https://kalima-arabic.web.app' }],
    repo: 'https://github.com/ncchen99/Arabic-Learning',
  },
  {
    id: 'htmldrop',
    group: 'mine',
    name: { zh: 'HTML Drop', en: 'HTML Drop' },
    line: {
      zh: '把 HTML 檔或靜態網站資料夾丟進去，拿到一個可以傳給別人的連結。',
      en: 'Drop in an HTML file or a static site folder and get a link you can send.',
    },
    note: { zh: '上傳要輸入密碼', en: 'Uploading asks for a password' },
    media: { img: 'htmldrop', alt: { zh: 'HTML Drop 上傳完成、拿到分享連結', en: 'HTML Drop with a share link ready' } },
    get: [{ kind: 'web', url: 'https://htm1drop.pages.dev/' }],
    repo: 'https://github.com/ncchen99/Htmldrop',
  },
  {
    id: 'florsent',
    group: 'mine',
    name: { zh: 'Florsent', en: 'Florsent' },
    line: {
      zh: '滑社群滑太久時，畫面會慢慢變淡，輕輕問你要不要停下來深呼吸。',
      en: 'When you’ve scrolled too long, the screen slowly fades and gently asks if you’d like to take a breath.',
    },
    media: { img: 'florsent', alt: { zh: 'Florsent 的三個時刻：漸進提醒、呼吸練習、回到當下', en: 'Florsent’s three moments: a gentle fade, a breathing exercise, back to now' } },
    get: [
      // Not on Google Play yet. Package name app.florsent: 'https://play.google.com/store/apps/details?id=app.florsent'.
      { kind: 'android', url: null, soon: true },
    ],
    repo: 'https://github.com/Cherish-Cooperative/Florsent',
  },

  // ── 參與的開源專案 ────────────────────────────────────────────────────────
  {
    id: 'multisub',
    group: 'oss',
    name: { zh: 'MultiSub 雙語字幕', en: 'MultiSub' },
    by: { zh: '朋友 snch1211 發起', en: 'Started by my friend snch1211' },
    line: {
      zh: '看 Netflix 時同時顯示兩種語言的字幕，也可以只在難字後面標上意思。',
      en: 'Shows Netflix subtitles in two languages at once, or adds short meanings after the hard words.',
    },
    media: { img: 'multisub', alt: { zh: 'Netflix 畫面同時顯示英文和中文字幕', en: 'Netflix with English and Chinese subtitles together' } },
    get: [
      // In review at the Chrome Web Store. When it is live: url 'https://chromewebstore.google.com/detail/hcnghmmhpelilcegegddhklajlgdmcfm'.
      { kind: 'chrome', url: null, soon: true },
      { kind: 'mac-safari', url: 'https://github.com/ncchen99/Multisub/releases/latest', req: { zh: 'Apple 晶片、macOS 15 以上', en: 'Apple silicon, macOS 15+' } },
      { kind: 'brew', cmd: 'brew install --cask ncchen99/multisub/multisub' },
      { kind: 'site', url: 'https://snch1211.github.io/multisub/' },
    ],
    repo: 'https://github.com/snch1211/multisub',
  },
  {
    id: 'focus-buffer',
    group: 'oss',
    name: { zh: '先緩緩', en: 'Focus Buffer' },
    line: {
      zh: '打開分心網站之前，先蓋上一個提醒畫面，想繼續就等 10 秒。',
      en: 'Before a distracting site opens, a reminder screen asks you to wait 10 seconds.',
    },
    media: { img: 'focus-buffer', alt: { zh: '打開 YouTube 時出現的提醒畫面', en: 'The reminder screen over YouTube' } },
    get: [
      { kind: 'ios', url: 'https://apps.apple.com/tw/app/id6837897632' },
      { kind: 'mac-store', url: 'https://apps.apple.com/tw/app/id6837897632?platform=mac' },
      // Not on the Chrome Web Store yet; no listing ID so far.
      { kind: 'chrome', url: null, soon: true },
    ],
    repo: 'https://github.com/ncchen99/focus-buffer-extension',
  },
  {
    id: 'crisp',
    group: 'oss',
    name: { zh: 'Crisp', en: 'Crisp' },
    by: { zh: 'didriksg 發起', en: 'Started by didriksg' },
    line: {
      zh: 'Mac 的外接螢幕控制：清晰的 HiDPI 縮放、用 DDC 調亮度，還有預設組合。',
      en: 'External monitor control for the Mac: sharp HiDPI scaling, DDC brightness and presets.',
    },
    media: { video: 'crisp', alt: { zh: '從選單列打開 Crisp 調整外接螢幕', en: 'Adjusting an external display from Crisp in the menu bar' } },
    get: [
      { kind: 'mac', url: 'https://github.com/didriksg/Crisp/releases/latest/download/Crisp.dmg', req: { zh: 'macOS 14 以上', en: 'macOS 14+' } },
      { kind: 'brew', cmd: 'brew install --cask crisp' },
      { kind: 'site', url: 'https://crispmac.app/' },
    ],
    repo: 'https://github.com/didriksg/Crisp',
  },
  {
    id: 'parley',
    group: 'oss',
    name: { zh: 'Parley', en: 'Parley' },
    by: { zh: 'pathorsAI 團隊的專案', en: 'A pathorsAI project' },
    line: {
      zh: '錄下通話雙方的聲音，即時逐字稿、會後整理重點，再交給你慣用的 AI 查。',
      en: 'Records both sides of a call, transcribes it live, writes a debrief, and lets your own AI search it all.',
    },
    media: { img: 'parley', alt: { zh: 'Parley 的錄音資料庫，依日期分組', en: 'Parley’s recording library, grouped by day' } },
    get: [
      { kind: 'mac', url: 'https://api.parley.tw/download?platform=macos' },
      { kind: 'windows', url: 'https://api.parley.tw/download?platform=windows' },
      { kind: 'ios', url: 'https://apps.apple.com/app/id6795031201' },
      // The README mentions an Android companion app but gives no link yet.
      { kind: 'android', url: null, soon: true },
      { kind: 'site', url: 'https://parley.tw' },
    ],
    repo: 'https://github.com/pathorsAI/parley',
  },

  // ── 其他作品 ──────────────────────────────────────────────────────────────
  {
    id: 'taigi',
    group: 'more',
    name: { zh: '台語文教學共融平台', en: 'Taigi Education Platform' },
    line: {
      zh: '給台語老師和學習者的平台：教學資源、台語逐字稿、朗讀和文字轉換。',
      en: 'For Taiwanese teachers and learners: teaching material, transcripts, read-aloud and text conversion.',
    },
    media: { img: 'taigi', alt: { zh: '台語文教學共融平台：讓台語的聲音在人群中傳播', en: 'Taigi Education Platform banner' } },
    get: [{ kind: 'web', url: 'https://www.taigiedu.com' }],
  },
  {
    id: 'ncku-ca',
    group: 'more',
    name: { zh: '成大社團聯合會', en: 'NCKU Club Association' },
    line: {
      zh: '社聯會的官方網站，公告、表單、點名和保證金管理都在這裡。',
      en: 'The official site, with notices, forms, roll call and deposit tracking.',
    },
    media: { img: 'ncku-ca', alt: { zh: '成大社團聯合會網站首頁', en: 'NCKU Club Association home page' } },
    get: [{ kind: 'web', url: 'https://ncku-ca.vercel.app' }],
    repo: 'https://github.com/ncchen99/NCKU-CA',
  },
  {
    id: 'hmsstc',
    group: 'more',
    name: { zh: '夏漢民太空科技中心', en: 'Hsia Han-Min Space Science and Technology Center' },
    line: {
      zh: '成大太空中心的中英雙語官方網站，有最新消息、太空任務和活動相簿。',
      en: 'NCKU’s space center site in Chinese and English: news, missions and event albums.',
    },
    media: { img: 'hmsstc', alt: { zh: '夏漢民太空科技中心網站首頁，背景是地球', en: 'The space center’s home page over a view of Earth' } },
    get: [{ kind: 'web', url: 'https://hmsstc.ncku.edu.tw/' }],
  },
  {
    id: 'photofolio',
    group: 'more',
    name: { zh: 'Photofolio 攝影作品集', en: 'Photofolio' },
    line: {
      zh: '幫朋友做的攝影作品集，一本本相簿用瀑布流排開。',
      en: 'A photo portfolio made for a friend, each album laid out in a masonry grid.',
    },
    media: { img: 'photofolio', alt: { zh: '攝影作品集首頁的相簿封面', en: 'Album covers on the portfolio’s home page' } },
    get: [{ kind: 'web', url: 'https://horseface.netlify.app/' }],
    repo: 'https://github.com/ncchen99/Photofolio',
  },
];

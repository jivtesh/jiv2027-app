// Browser test for the Jiv 2027 app. Runs the page against a stand-in GitHub, with made-up data.
// Run: npm test        Screenshots too: set SHOTS=some/folder        Use other data: set DATA=folder/with/csv/files
import {chromium} from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createMock, routeGitHub} from "./mock-github.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const pad = n => String(n).padStart(2, "0");
const d = new Date(), today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const SAMPLE = {
  rooms: "id,name\nlove,Love\nkids,Kids\nfamily,Family\nfriends,Friends\npurpose,Purpose\nplay,Play\ngrowth,Growth\nself,Self-care\nwork,Work\nbase,Basement\n",
  quests: "id,title,room,times_per_week,status,minutes,from,added\nq1,Morning stretch,Self-care,5,open,10,jiv,2026-12-01\nq2,Call a friend,Friends,1,open,,jiv,2026-12-01\nq3,Practise guitar,Growth,3,open,20,jiv,2026-12-01\nq4,\"Walk, no phone\",Self-care,3,open,30,jiv,2026-12-01\n",
  todos: "id,title,room,status,done_on,minutes,wish,from,added\nt1,Book the dentist,Basement,open,,10,,jiv,2026-12-01\nt2,\"Plan the weekend, with the kids\",Kids,open,,,,jiv,2026-12-02\nt3,Fix the bike,Play,open,,60,,jiv,2026-12-03\nt4,Send the invoice,Work,done,2026-12-04,,,jiv,2026-12-03\n",
  ideas: "id,idea,room,added\ni1,Start a book club,Friends,2026-12-05\n",
  challenges: "id,title,in_the_way,small_step,step_minutes,step_from,status,added\nc1,Sleep earlier,\"Phone in bed, every night\",Charge the phone in the kitchen,2,claude,open,2026-12-05\n",
  checkins: "date,energy,minutes,offered\n",
  log: "date,time,item_id,item,action\n2026-12-04,10:00,t4,Send the invoice,done\n",
  surprises: "surprise\nDance to one song\n\"Drink a glass of water, slowly\"\n",
  settings: "key,value\ntreat_for_a_full_house,A nice dinner\n"
};
const files = {};
if (process.env.DATA) { for (const f of fs.readdirSync(process.env.DATA)) if (f.endsWith(".csv")) files[`data/${f}`] = fs.readFileSync(path.join(process.env.DATA, f), "utf8").replace(/\r\n/g, "\n"); }
else for (const [k, v] of Object.entries(SAMPLE)) files[`data/${k}.csv`] = v;
const real = !!process.env.DATA;

const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "") || "index.html");
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  const type = {".html": "text/html; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json"}[path.extname(p)] || "application/octet-stream";
  res.writeHead(200, {"content-type": type}); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/index.html`;

let fails = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  " + extra}`); if (!ok) fails++; };
const tab = (p, t) => p.locator(`#bnav [data-tab=${t}]:visible, #dtabs [data-tab=${t}]:visible`).first().click();
const waitFor = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await new Promise(r => setTimeout(r, 150)); } return false; };

const st = createMock(files);
const browser = await chromium.launch();
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, {recursive: true});
const errors = [];

async function session(viewport, mobile){
  const ctx = await browser.newContext({viewport, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile, colorScheme: "light"});
  await routeGitHub(ctx, st);
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(m.text()); });
  return {ctx, page};
}

try {
  const {ctx, page} = await session({width: 390, height: 844}, true);
  await page.goto(url);
  check("setup screen shows first", await page.getByRole("button", {name: "Open my lists"}).isVisible());
  check("no save pill before there is a key", !(await page.locator("#sync").isVisible()));
  const href = await page.locator("#keyLink").getAttribute("href");
  check("key link asks for contents write on jivtesh", href.includes("contents=write") && href.includes("target_name=jivtesh") && href.includes("expires_in=366"), href);
  if (shots) await page.screenshot({path: `${shots}/0-setup-phone.png`});

  await page.fill("input[name=token]", "wrong");
  await page.click("button[type=submit]");
  await page.waitForSelector(".err");
  check("a bad key shows a plain error", (await page.textContent(".err")).includes("doesn't accept"));

  await page.fill("input[name=token]", "test-token");
  await page.click("button[type=submit]");
  await page.waitForSelector(".hero");
  const openTodos = (files["data/todos.csv"].match(/,open,/g) || []).length;
  check("hero counts open to-dos", (await page.textContent(".hero .stats")).includes(`${openTodos}`));
  check("house has a window per room", (await page.locator(".win").count()) === files["data/rooms.csv"].trim().split("\n").length - 1);
  if (shots) { await page.screenshot({path: `${shots}/1-now-phone.png`, fullPage: true}); }

  if (!real) {
    await page.click("button.en[data-e=close]");
    await page.waitForSelector(".offer");
    const offers = await page.locator(".offer").count();
    check("closure offers one to three things", offers >= 1 && offers <= 3, String(offers));
    const before = st.file("todos");
    const firstId = await page.locator(".offer button[data-a=done]").first().getAttribute("data-id");
    const kind = await page.locator(".offer button[data-a=done]").first().getAttribute("data-kind");
    await page.locator(".offer button[data-a=done]").first().click();
    check("check-in and done land as commits", await waitFor(() => st.file("log").includes(`,${firstId},`) && st.file("checkins").split("\n").length > 2, 20000), st.requests.slice(-6).join(" | "));
    if (kind === "todo") {
      const row = st.file("todos").split("\n").find(l => l.startsWith(firstId + ","));
      check("to-do row marked done today", row.includes(`,done,${today},`), row);
      const untouched = before.split("\n").filter(l => !l.startsWith(firstId + ","));
      check("other to-do lines unchanged byte for byte", untouched.every(l => st.file("todos").split("\n").includes(l)));
    }
    check("checkins row has energy close", /,close,30,/.test(st.file("checkins")), st.file("checkins"));

    // open a to-do with a comma, mark it done in its sheet, while an agent commits at the same time
    st.beforePatch = () => st.externalCommit(f => { f["data/ideas.csv"] += `${today.replace(/-/g, "")}z,Agent idea,,${today}\n`; }, "Add idea: Agent idea");
    await tab(page, "plan");
    await page.locator(`.it[data-id=t2]`).first().click();
    await page.waitForSelector(".sheet");
    await page.click(".sheet button[data-act=move][data-a=done]");
    check("survives an agent commit at the same moment", await waitFor(() => st.file("todos").includes(`t2,"Plan the weekend, with the kids",Kids,done,${today},`)), st.file("todos"));
    check("agent's idea kept", st.file("ideas").includes("Agent idea"));
    check("one rejected push was retried", st.rejected >= 1, String(st.rejected));

    // add a to-do with time and when, which adds two optional columns at the end
    await page.click(".fab");
    await page.fill(".sheet textarea[name=t]", "Buy stamps, the nice ones");
    await page.click(".sheet [data-k=room][data-v=Basement]");
    await page.click(".sheet [data-k=minutes][data-v='15']");
    await page.click(".sheet [data-k=when][data-v=week]");
    await page.click(".sheet button[type=submit]");
    const id = today.replace(/-/g, "") + "a";
    check("new to-do lands with a date id", await waitFor(() => st.file("todos").includes(`${id},"Buy stamps, the nice ones",Basement,open,,15,,jiv,${today},`)), st.file("todos"));
    const lines = st.file("todos").trim().split("\n");
    check("new columns go last", lines[0].endsWith(",minutes_from,when") || lines[0].endsWith(",when,minutes_from"), lines[0]);
    check("every row has the same number of columns", lines.every(l => l.replace(/"[^"]*"/g, "").split(",").length === lines[0].split(",").length));
    check("commit message is plain", st.commit().message === "Add to-do: Buy stamps, the nice ones", st.commit().message);

    // undo before it is sent
    const head = st.head;
    await page.click(".fab");
    await page.fill(".sheet textarea[name=t]", "Something to undo");
    await page.click(".sheet button[type=submit]");
    await page.locator(".toast button", {hasText: "Undo"}).last().click();
    await new Promise(r => setTimeout(r, 6500));
    check("undo stops the commit", st.head === head && !st.file("todos").includes("Something to undo"));

    // the review deck: plan the first card for tonight, then close
    await page.click("button[data-act=deck][data-mode=plan]");
    await page.waitForSelector(".deck .dcard");
    if (shots) await page.screenshot({path: `${shots}/4-deck-phone.png`});
    const title = (await page.textContent(".deck h2")).trim();
    await page.click(".whens button[data-v=tonight]");
    await page.waitForTimeout(400);
    await page.click(".deck .dtop button[data-act=close]");
    check("deck saves one commit", await waitFor(() => st.commit().message === "Plan review: 1 to-do"), st.commit().message);
    check("deck sets when to today", st.file("todos").split("\n").some(l => l.includes(title) && l.endsWith(`,${today}`)), st.file("todos"));

    // an agent changes the data: the app notices on its next check
    st.externalCommit(f => { f["data/ideas.csv"] += `${today.replace(/-/g, "")}y,Idea from an agent,,${today}\n`; }, "Add idea: Idea from an agent");
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    check("shows what an agent changed", await waitFor(async () => (await page.locator(".toast").allTextContents()).some(t => t.includes("Idea from an agent"))));
    await tab(page, "ideas");
    check("ideas tab shows the agent's idea", await waitFor(async () => (await page.textContent("main")).includes("Idea from an agent")));
  }

  await tab(page, "time");
  await page.waitForSelector(".tile");
  check("time map draws a tile per open to-do", (await page.locator(".tile").count()) === (st.file("todos").match(/,open,/g) || []).length);
  if (shots) {
    await page.screenshot({path: `${shots}/2-time-phone.png`, fullPage: true});
    await tab(page, "plan"); await page.waitForSelector(".lane");
    await page.screenshot({path: `${shots}/3-plan-phone.png`, fullPage: true});
    await page.click("button[data-act=deck][data-mode=plan]"); await page.waitForTimeout(450);
    await page.screenshot({path: `${shots}/4-deck-phone.png`});
    await page.click(".deck .dtop button[data-act=close]"); await page.waitForTimeout(200);
    await tab(page, "ideas"); await page.waitForTimeout(200);
    await page.screenshot({path: `${shots}/5-ideas-phone.png`, fullPage: true});
  }
  await ctx.close();

  if (shots) {
    const {ctx: c2, page: p2} = await session({width: 1280, height: 900}, false);
    await p2.goto(url);
    await p2.evaluate(() => localStorage.setItem("jiv27.cfg", JSON.stringify({token: "test-token", owner: "jivtesh", repo: "jiv2027", branch: "main", remember: true})));
    await p2.reload(); await p2.waitForSelector(".hero"); await p2.waitForTimeout(400);
    await p2.screenshot({path: `${shots}/6-now-pc.png`, fullPage: true});
    await tab(p2, "time"); await p2.waitForSelector(".tile");
    await p2.screenshot({path: `${shots}/7-time-pc.png`, fullPage: true});
    await tab(p2, "plan"); await p2.waitForSelector(".lane");
    await p2.screenshot({path: `${shots}/8-plan-pc.png`, fullPage: true});
    await c2.close();
  }
  check("no errors in the page", errors.length === 0, errors.join(" | "));
} catch (e) {
  fails++; console.log("FAIL  test crashed: " + (e && e.stack || e));
} finally {
  await browser.close(); server.close();
}
console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);

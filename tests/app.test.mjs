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
const tab = async (p,t) => {
  if (["days","slots","wall","year"].includes(t)) return p.locator(`#bnav [data-tab=${t}]:visible, #dtabs [data-tab=${t}]:visible`).first().click();
  // Keep regression coverage of the original review and time-map helpers.
  await p.evaluate(t=>{ui.tab=t;render();},t);
};
const waitFor = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await new Promise(r => setTimeout(r, 150)); } return false; };

const st = createMock(files);
const browser = await chromium.launch(process.env.TEST_CHROME ? {channel:"chrome"} : {});
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, {recursive: true});
const errors = [];

async function session(viewport, mobile, mock=st){
  const ctx = await browser.newContext({viewport, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile, colorScheme: "light"});
  await routeGitHub(ctx, mock);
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
  await page.waitForSelector(".day-grid");
  check("approved three-day view opens first", await page.locator(".day-card").count() === 3);
  await tab(page,"now");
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
    await page.click(".sheet [data-k=when][data-v=near]");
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
    await p2.reload(); await p2.waitForSelector(".day-grid"); await tab(p2,"now"); await p2.waitForTimeout(400);
    await p2.screenshot({path: `${shots}/6-now-pc.png`, fullPage: true});
    await tab(p2, "time"); await p2.waitForSelector(".tile");
    await p2.screenshot({path: `${shots}/7-time-pc.png`, fullPage: true});
    await tab(p2, "plan"); await p2.waitForSelector(".lane");
    await p2.screenshot({path: `${shots}/8-plan-pc.png`, fullPage: true});
    await c2.close();
  }

  // The complete dataset stays in memory behind the stand-in API, never on the network.
  const calm=createMock(files);
  const {ctx:c3,page:p3}=await session({width:1120,height:900},false,calm);
  await p3.goto(url);
  await p3.evaluate(()=>localStorage.setItem("jiv27.cfg",JSON.stringify({token:"test-token",owner:"jivtesh",repo:"jiv2027",branch:"main",remember:true})));
  await p3.reload(); await p3.waitForSelector(".day-grid");
  check("planner does not seed or change the dataset on load",calm.patches===0);
  await tab(p3,"wall");
  check("wall starts with related groups",await p3.locator("[data-wall-view]").inputValue()==="area");
  const expected=await p3.evaluate(()=>filterNotes(allNotes()).map(noteKey).sort());
  const seen=new Set();
  const areas=await p3.locator("[data-act=wall-area]").evaluateAll(els=>els.map(e=>e.dataset.area));
  for (const area of areas) {
    await p3.locator(`[data-area=${area}]`).click();
    for (let i=0;i<100;i++) {
      const notes=await p3.locator("main [data-note]").evaluateAll(els=>els.map(e=>e.dataset.note));
      check(`${area} page ${i+1} stays at six notes or fewer`,notes.length<=6);
      for (const key of notes) seen.add(key);
      const next=p3.locator(".pager button[data-d='1']");
      if (await next.isDisabled()) break;
      await next.click();
    }
  }
  check("every open CSV item is reachable across groups and pages",JSON.stringify([...seen].sort())===JSON.stringify(expected));
  await p3.evaluate(()=>{ui.page=0;ui.wallArea="";render();});
  for (const t of ["days","slots","wall","year"]) {
    await tab(p3,t);
    if (shots) await p3.screenshot({path:path.join(shots,`calm-${t}-pc.png`),fullPage:true});
    check(`${t} has no horizontal overflow on PC`,await p3.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p3.setViewportSize({width:390,height:844});
  for (const t of ["days","slots","wall","year"]) {
    await tab(p3,t);
    if (shots) await p3.screenshot({path:path.join(shots,`calm-${t}-phone.png`),fullPage:true});
    check(`${t} has no horizontal overflow on phone`,await p3.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }

  if (!real) {
    const math=await p3.evaluate(()=>{
      const saved=M, records=M.availability;
      M={...M,settings:{planner_weekday_hours:"2",planner_weekend_hours:"4",planner_rest_percent:"25",planner_include_quests:"no"},availability:[]};
      const midnight=yearPerspective(new Date(2026,11,31,23,30));
      const lastDay=yearPerspective(new Date(2026,11,31,10,0));
      M.settings.planner_weekday_hours="0";M.settings.planner_weekend_hours="0";
      const zero=yearPerspective(new Date(2026,11,31,10));
      Object.assign(M.settings,{"planner_checked:2026-12-30":"yes",planner_rest_percent:"0"});
      M.availability=[{id:"a",date:"2026-12-30",start:"09:00",end:"12:00",title:"One"},
        {id:"b",date:"2026-12-30",start:"11:00",end:"14:00",title:"Two"}];
      const overlap=dayPlan("2026-12-30",new Date(2026,11,30,8));
      const mapped=yearPerspective(new Date(2026,11,30,8));
      M.availability.push({id:"bad",date:"2026-12-30",start:"nonsense",end:"15:00"});
      const invalid=dayPlan("2026-12-30",new Date(2026,11,30,8));
      M={...M,settings:{planner_weekday_hours:"2",planner_weekend_hours:"4",planner_rest_percent:"25",planner_include_quests:"no"},availability:[]};
      M.todos=M.todos.map(t=>t.id==="t1"?{...t,when:"2026-12-31"}:t); M.open={...M.open,todos:M.todos.filter(t=>t.status==="open")};
      const planned=yearPerspective(new Date(2026,11,31,10));
      const rollover=yearPerspective(new Date(2027,0,1,0));
      M.settings.planner_include_quests="yes";
      const beforeParking=yearPerspective(new Date(2026,11,31,0)).recurring;
      M.open={...M.open,quests:M.open.quests.map(q=>q.id==="q1"?{...q,when:"someday"}:q)};
      const parked=yearPerspective(new Date(2026,11,31,0)).recurring;
      const result={late:midnight.gross,last:[lastDay.gross,lastDay.rest,lastDay.available],zero:zero.available,
        overlap:overlap.free,mapped:mapped.gross,invalid:invalid.free,planned:[planned.committed,planned.available],
        missing:planned.missing,rollover:rollover.year,fitKeys:planned.fits.map(noteKey),parkedTime:beforeParking-parked};
      M=saved;M.availability=records;render();return result;
    });
    check("elapsed last-day hours are excluded",math.late===0);
    check("year-end rest and free capacity use exact minutes",JSON.stringify(math.last)==="[120,30,90]");
    check("zero availability stays zero",math.zero===0);
    check("overlapping busy times counted once",math.overlap===540 && math.mapped===540);
    check("invalid busy blocks cannot inflate available time",math.invalid===0);
    check("planned effort is subtracted once",JSON.stringify(math.planned)==="[10,80]" && !math.fitKeys.includes("todo:t1"));
    check("missing estimates stay separate",math.missing===1);
    check("year horizon rolls forward without hard-coded 2027",math.rollover===2027);
    check("parked recurring quests do not consume the year budget",Math.abs(math.parkedTime-50/7)<.000001);

    await p3.setViewportSize({width:1120,height:900});
    await tab(p3,"days");
    await p3.locator("[data-planner-date]").fill("2026-12-30");
    await p3.locator("[data-planner-date]").dispatchEvent("change");
    await p3.locator(".day-card").first().getByRole("button",{name:"Busy time",exact:false}).click();
    await p3.fill('[name=title]',"Workshop");
    await p3.fill('[name=start]',"11:00");await p3.fill('[name=end]',"23:00");
    await p3.click('form[data-form=busy] button[type=submit]');
    check("busy time is an undoable CSV addition",await p3.evaluate(()=>queue.some(o=>o.changes.some(c=>c.f==="availability" && c.t==="add"))));
    await p3.evaluate(()=>{queue.forEach(o=>o.ready=0);scheduleSync(0);});
    check("busy time persists to its CSV",await waitFor(()=>calm.file("availability")?.includes("Workshop")));

    await tab(p3,"slots");
    // The first gap is 09:00-11:00. Give the bike 4 hours, then physically drop it into 2 hours.
    await p3.evaluate(()=>{saveField(findItem("todo","t3"),"minutes","240");});
    const source=p3.locator('.sticky[data-kind=todo][data-id=t3]').first();
    const target=p3.locator('[data-drop="slot:2026-12-30@09:00"]');
    const a=await source.boundingBox(), b=await target.boundingBox();
    await p3.mouse.move(a.x+a.width/2,a.y+20);await p3.mouse.down();
    await p3.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:20});
    await p3.waitForTimeout(120);await p3.mouse.up();
    await p3.waitForSelector('.sheet[aria-label="A little too big"]');
    check("pointer drag offers a split when the note is too big",await p3.getByRole("button",{name:"Split into two",exact:true}).isVisible());
    await p3.click('[data-act=split]');
    const split=await p3.evaluate(()=>({parts:M.todos.filter(t=>t.title.startsWith("Fix the bike")),log:serialiseCsv(view.log)}));
    check("split keeps both parts and total effort",split.parts.length===2 && split.parts.reduce((s,x)=>s+x.minutes,0)===240);
    check("split places only the part that fits",split.parts.filter(t=>t.when==="2026-12-30" && t.slotStart==="09:00").length===1);
    await p3.evaluate(()=>{queue.forEach(o=>o.ready=0);scheduleSync(0);});
    check("split saves both rows in one operation",await waitFor(()=>calm.file("todos").includes("Fix the bike (2/2)")));
    const persisted=calm.file("todos");
    await p3.reload();await p3.waitForSelector(".slot-grid");
    check("slots and notes survive reload",await p3.evaluate(()=>M.todos.some(t=>t.title==="Fix the bike (1/2)" && t.slotStart==="09:00")));
    check("existing CSV rows stay in order after splitting",persisted.indexOf("t1,")<persisted.indexOf("t2,") && persisted.indexOf("t2,")<persisted.indexOf("t3,"));
    check("splitting leaves the log byte for byte",calm.file("log")===files["data/log.csv"]);

    await tab(p3,"wall");
    check("filters stay open when rendering before the toggle event",await p3.evaluate(()=>{
      document.querySelector(".filter-drawer").open=true;render();
      return document.querySelector(".filter-drawer").open;
    }));
    await p3.selectOption("[data-filter=filterKind]","todo");
    await p3.fill("[data-search]","dentist");
    check("search and kind filters work together",await p3.locator("main [data-note]").count()===1);
    await p3.locator('.sticky[data-id=t1]').click();
    await p3.fill("[data-field=notes]","Left a message.\nTry again tomorrow.");
    await p3.click(".sheet [data-act=close]");
    check("closing after a native text change keeps the sheet closed",await p3.locator(".sheet").count()===0);
    await p3.evaluate(()=>{queue.forEach(o=>o.ready=0);scheduleSync(0);});
    check("dictation notes preserve commas and newlines in CSV",await waitFor(()=>calm.file("todos").includes('"Left a message.\nTry again tomorrow."')));
    await p3.locator('.sticky[data-id=t1] [data-act=move]').click();
    check("done disappears from open wall",await p3.locator("main [data-note]").count()===0);
    await p3.locator(".toast button",{hasText:"Undo"}).last().click();
    check("undo brings the note back",await p3.locator("main [data-note]").count()===1);

    // A touch pointer uses the same drag path, while cancellation must do nothing.
    await p3.setViewportSize({width:390,height:844});
    const touch=p3.locator('.sticky[data-id=t1]');
    await touch.scrollIntoViewIfNeeded();
    const tr=await touch.boundingBox();
    await touch.dispatchEvent("pointerdown",{pointerId:77,pointerType:"touch",button:0,clientX:tr.x+20,clientY:tr.y+20});
    await p3.evaluate(()=>document.dispatchEvent(new PointerEvent("pointercancel",{pointerId:77,pointerType:"touch",bubbles:true})));
    check("cancelled touch leaves the note unchanged",await p3.evaluate(()=>findItem("todo","t1").status==="open" && !stickyDrag));
    await p3.locator('[data-act=clear-filters]').click();
    await p3.locator('[data-act=small-win]').click();
    check("small win opens an unfinished short note",await p3.evaluate(()=>{const it=findItem(ui.layer.kind,ui.layer.id);return it.minutes<=20 && !finished(it);}));
    await p3.locator(".sheet [data-act=close]").click();

    const {ctx:c4,page:p4}=await session({width:1120,height:900},true,calm);
    await p4.goto(url);
    await p4.evaluate(()=>localStorage.setItem("jiv27.cfg",JSON.stringify({token:"test-token",owner:"jivtesh",repo:"jiv2027",branch:"main",remember:true})));
    await p4.reload();await p4.waitForSelector(".day-grid");
    check("a second device reads the saved note",await p4.evaluate(()=>findItem("todo","t1").notes==="Left a message.\nTry again tomorrow."));
    await tab(p4,"wall");
    await p4.locator(".filter-drawer summary").click();
    await p4.selectOption("[data-filter=filterKind]","todo");
    await p4.fill("[data-search]","dentist");
    await p4.selectOption("[data-wall-view]","time");
    const touchSource=p4.locator('.sticky[data-id=t1]'), touchTarget=p4.locator('[data-drop="time:hour"]');
    await touchSource.scrollIntoViewIfNeeded();
    const ts=await touchSource.boundingBox(), tt=await touchTarget.boundingBox();
    const cdp=await c4.newCDPSession(p4), sx=ts.x+30,sy=ts.y+25,ex=tt.x+tt.width/2,ey=tt.y+40;
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:sx,y:sy,id:1}]});
    for (let i=1;i<=12;i++) {
      await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:sx+(ex-sx)*i/12,y:sy+(ey-sy)*i/12,id:1}]});
      await p4.waitForTimeout(25);
    }
    await p4.waitForTimeout(100);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    check("touch drag changes effort and moves the note",await p4.evaluate(()=>findItem("todo","t1").minutes===45) &&
      await p4.locator('[data-drop="time:hour"] .sticky[data-id=t1]').count()===1);
    await cdp.detach();
    await p4.evaluate(()=>{queue.forEach(o=>o.ready=0);scheduleSync(0);});
    check("touch edit persists through GitHub",await waitFor(()=>calm.file("todos").includes("t1,Book the dentist,Basement,open,,45")));

    await tab(p4,"days");
    await p4.click('[data-act=planner-settings]');
    await p4.fill('[name=weekday]',"0");await p4.fill('[name=weekend]',"0");await p4.fill('[name=rest]',"0");
    await p4.uncheck('[name=quests]');
    calm.beforePatch=()=>calm.externalCommit(f=>{f["data/settings.csv"]+="another_agent,keep this\n";},"Setting from another agent");
    await p4.click('form[data-form=planner-settings] button[type=submit]');
    await p4.evaluate(()=>{queue.forEach(o=>o.ready=0);scheduleSync(0);});
    check("planning settings persist without overwriting another agent",await waitFor(()=>calm.file("settings").includes("planner_weekday_hours,0") &&
      calm.file("settings").includes("another_agent,keep this")));
    await tab(p4,"year");
    check("zero settings immediately update the year view",await p4.evaluate(()=>yearPerspective().gross===0));

    await tab(p4,"slots");
    await p4.click('[data-act=clear-filters]');
    await p4.locator("[data-planner-date]").fill("2026-12-30");
    await p4.locator("[data-planner-date]").dispatchEvent("change");
    calm.externalCommit(f=>{f["data/availability.csv"]+="agent1,2026-12-30,09:00,11:00,New appointment,open,agent,agent\n";},"New busy block");
    await p4.evaluate(()=>refresh());
    check("a changed busy interval returns its notes to the tray",await p4.locator('[data-drop=tray] .sticky[data-id=t3]').count()===1);
    check("rescheduling never deletes the note",await p4.evaluate(()=>findItem("todo","t3").when==="2026-12-30"));

    await tab(p4,"wall");
    await p4.selectOption("[data-wall-view]","area");
    await p4.locator("[data-area=home]").click();
    const groupSource=await p4.locator('.sticky[data-id=t1]').boundingBox();
    const groupTarget=await p4.locator('[data-drop="group:movement"]').boundingBox();
    await p4.mouse.move(groupSource.x+30,groupSource.y+25);await p4.mouse.down();
    await p4.mouse.move(groupTarget.x+30,groupTarget.y+20,{steps:15});
    await p4.waitForTimeout(120);await p4.mouse.up();
    check("moving a group preserves the room and note",await p4.evaluate(()=>{
      const it=findItem("todo","t1");return it.group==="movement" && it.room.name==="Basement" && it.notes.includes("Try again");
    }));
    await p4.evaluate(()=>{queue.forEach(o=>o.ready=0);scheduleSync(0);});
    check("manual group is saved to its existing row",await waitFor(()=>calm.file("todos").includes(",movement")));
    await p4.reload();await p4.waitForSelector(".area-tabs");
    await p4.locator("[data-area=movement]").click();
    check("saved grouping survives reload",await p4.locator('.area-board .sticky[data-id=t1]').count()===1);

    const grouping=await p4.evaluate(()=>({
      work:noteArea({title:"Training course",room:{id:"work"}}),
      exercise:noteArea({title:"Training with a coach",room:{id:"self"}}),
      people:noteArea({title:"Lunch together",room:{id:"family"}})
    }));
    check("automatic grouping separates work training, movement and relationships",
      grouping.work==="work" && grouping.exercise==="movement" && grouping.people==="relationships");
    const ideaCount=await p4.evaluate(()=>M.ideas.length), challengeCount=await p4.evaluate(()=>M.challenges.length);
    await p4.fill("[data-capture-text]","Try pottery.\nMaybe make a bowl and a cup.");
    await p4.locator('.capture-types [data-kind=idea]').click();
    check("idea button keeps dictated text and explains one-item capture",
      (await p4.locator(".sheet [data-draft-text]").inputValue()).includes("Maybe make") &&
      await p4.getByText("One note becomes one item.",{exact:false}).isVisible());
    await p4.click('form[data-form=add] button[type=submit]');
    check("a long note stays one idea until the user splits it",await p4.evaluate(n=>M.ideas.length===n+1,ideaCount));
    await p4.locator('.capture-types [data-kind=challenge]').click();
    await p4.fill(".sheet [data-draft-text]","Learn to draw");
    await p4.click(".sheet [data-k=room][data-v=Growth]");
    await p4.click('form[data-form=add] button[type=submit]');
    check("visible challenge action adds to challenges, with its room",await p4.evaluate(n=>
      M.challenges.length===n+1 && M.challenges.some(c=>c.title==="Learn to draw" && c.room.name==="Growth"),challengeCount));
    await p4.evaluate(()=>{queue.forEach(o=>o.ready=0);scheduleSync(0);});
    check("ideas and challenges reach their own CSV files",await waitFor(()=>calm.file("ideas").includes("Try pottery.") && calm.file("challenges").includes("Learn to draw")));
    await c4.close();
  }
  await c3.close();
  if (!real) {
    const garden = createMock({...files,
      "data/todos.csv": '\uFEFFid,title,status,extra\r\nx,"Line one,\nline two",open,keep\r\ny,"<img src=x>",open,other\r\n'});
    const ctx = await browser.newContext({viewport:{width:375,height:812}});
    await routeGitHub(ctx,garden);
    const page = await ctx.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", e=>errors.push(e.message));
    await page.goto(new URL("garden/index.html",url).href);
    await page.fill("#key","test-token");
    await page.click("#login button");
    await page.waitForSelector(".row");
    check("Garden mobile layout and safe text",await page.evaluate(()=>!document.querySelector("img") && document.body.scrollWidth<=innerWidth && !localStorage.length && !sessionStorage.length));
    const log = garden.file("log");
    garden.beforePatch = ()=>garden.externalCommit(f=>{
      f["data/todos.csv"]=f["data/todos.csv"].replace("keep","external");
      f["data/log.csv"]+="2026-01-01,08:00,y,Other,later\n";
    },"Another device");
    await page.getByRole("button",{name:"Done",exact:true}).first().click();
    await page.waitForSelector("#notice:text('Saved')");
    check("Garden retries and preserves raw rows",garden.rejected===1 && garden.file("todos").startsWith('\uFEFFid,title,status,extra,done_on\r\n') && garden.file("todos").includes('done,external,') && garden.file("todos").endsWith('y,"<img src=x>",open,other\r\n'));
    check("Garden appends once in same commit",garden.file("log").startsWith(log+"2026-01-01,08:00,y,Other,later\n") && garden.file("log").split(",x,").length===2 && garden.commit(garden.commit().parents[0]).message==="Another device");
    await page.click(".row button");
    await page.fill('[name=title]',"Local");
    garden.externalCommit(f=>{f["data/todos.csv"]=f["data/todos.csv"].replace("<img src=x>","Remote");},"Remote");
    await page.click("#edit .primary");
    await page.waitForSelector("#error:text('elsewhere')");
    check("Garden refuses same-field conflict",garden.commit().message==="Remote");
    await page.click("#cancel");
    await page.click("nav button:text('Quests')");
    const quests=garden.file("quests");
    await page.locator(".row button:last-child").first().click();
    await page.waitForSelector(".row button:disabled");
    check("Garden counts quest once without editing it",garden.file("quests")===quests && garden.file("log").includes(",q1,"));
    await page.click("nav button:text('Ideas')");
    await page.click("#add");
    await page.fill('[name=idea]','Tea, "outside"');
    await page.click("#edit .primary");
    await page.waitForSelector("article:has-text('Tea,')");
    check("Garden adds CSV idea",garden.file("ideas").includes('"Tea, ""outside"""'));
    await page.locator("article:has-text('Tea,') button").first().click();
    await page.click("#drop"); await page.click("#drop");
    await page.waitForSelector("dialog",{state:"hidden"});
    check("Garden retains dropped row",garden.file("ideas").includes("dropped"));
    await page.click("#lock");
    check("Garden locks",await page.isVisible("#login") && !await page.inputValue("#key") && !await page.locator(".row").count());
    await ctx.close();
  }
  check("no errors in the page", errors.length === 0, errors.join(" | "));
} catch (e) {
  fails++; console.log("FAIL  test crashed: " + (e && e.stack || e));
} finally {
  await browser.close(); server.close();
}
console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);

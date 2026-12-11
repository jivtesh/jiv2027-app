// A small stand-in for the GitHub API, enough for the app: refs, commits, trees, blobs, compare and commit lists.
// It refuses a ref update that is not a fast-forward, like GitHub does, so the retry path gets tested.
import crypto from "node:crypto";

const blobSha = t => crypto.createHash("sha1").update(`blob ${Buffer.byteLength(t)}\0`).update(t).digest("hex");

export function createMock(files, {owner = "jivtesh", repo = "jiv2027", token = "test-token"} = {}){
  const blobs = new Map(), trees = new Map(), commits = new Map();
  const putTree = fileMap => {
    const entries = Object.entries(fileMap).sort(([a], [b]) => a < b ? -1 : 1);
    for (const [, t] of entries) blobs.set(blobSha(t), t);
    const sha = crypto.createHash("sha1").update(JSON.stringify(entries.map(([p, t]) => [p, blobSha(t)]))).digest("hex");
    trees.set(sha, {...fileMap});
    return sha;
  };
  const makeCommit = (fileMap, message, parent, author = "jivtesh") => {
    const tree = putTree(fileMap);
    const sha = crypto.createHash("sha1").update(tree + message + (parent || "") + Math.random()).digest("hex");
    commits.set(sha, {sha, tree, parents: parent ? [parent] : [], message, author, date: new Date().toISOString()});
    return sha;
  };
  const st = {head: null, beforePatch: null, patches: 0, rejected: 0, requests: []};
  st.head = makeCommit(files, "Start", null);
  st.files = () => trees.get(commits.get(st.head).tree);
  st.file = name => st.files()[`data/${name}.csv`];
  st.commit = sha => commits.get(sha || st.head);
  st.externalCommit = (mutate, message, author = "GitHub Copilot") => { const f = {...st.files()}; mutate(f); st.head = makeCommit(f, message, st.head, author); return st.head; };
  const view = c => ({sha: c.sha, html_url: `https://github.com/${owner}/${repo}/commit/${c.sha}`, commit: {message: c.message, author: {name: c.author, date: c.date}}});
  const chain = (from, to) => { const out = []; let s = to; while (s && s !== from) { const c = commits.get(s); out.unshift(c); s = c.parents[0]; } return out; };

  st.handle = (method, url, body, headers) => {
    st.requests.push(`${method} ${url.pathname}`);
    if ((headers.authorization || "") !== `Bearer ${token}`) return [401, {message: "Bad credentials"}];
    const m = url.pathname.match(/^\/repos\/([^/]+)\/([^/]+)(\/.*)$/);
    if (!m || m[1] !== owner || m[2] !== repo) return [404, {message: "Not Found"}];
    const p = m[3];
    let x;
    if (method === "GET" && p === "/git/ref/heads/main") return [200, {object: {sha: st.head}}];
    if (method === "GET" && (x = p.match(/^\/git\/commits\/(\w+)$/))) { const c = commits.get(x[1]); return c ? [200, {sha: c.sha, tree: {sha: c.tree}, message: c.message}] : [404, {}]; }
    if (method === "GET" && (x = p.match(/^\/git\/trees\/(\w+)$/))) { const t = trees.get(x[1]); return t ? [200, {sha: x[1], truncated: false, tree: Object.entries(t).map(([path, text]) => ({path, type: "blob", mode: "100644", sha: blobSha(text)}))}] : [404, {}]; }
    if (method === "GET" && (x = p.match(/^\/git\/blobs\/(\w+)$/))) { const t = blobs.get(x[1]); return t != null ? [200, {sha: x[1], encoding: "base64", content: Buffer.from(t).toString("base64")}] : [404, {}]; }
    if (method === "POST" && p === "/git/trees") { const f = {...trees.get(body.base_tree)}; for (const e of body.tree) f[e.path] = e.content; return [201, {sha: putTree(f), tree: []}]; }
    if (method === "POST" && p === "/git/commits") {
      const sha = crypto.createHash("sha1").update(body.tree + body.message + Math.random()).digest("hex");
      commits.set(sha, {sha, tree: body.tree, parents: body.parents, message: body.message, author: "jivtesh", date: new Date().toISOString()});
      return [201, {sha, html_url: `https://github.com/${owner}/${repo}/commit/${sha}`}];
    }
    if (method === "PATCH" && p === "/git/refs/heads/main") {
      st.patches++;
      if (st.beforePatch) { const f = st.beforePatch; st.beforePatch = null; f(); }
      const c = commits.get(body.sha);
      if (!c || c.parents[0] !== st.head) { st.rejected++; return [422, {message: "Update is not a fast forward"}]; }
      st.head = body.sha; return [200, {object: {sha: body.sha}}];
    }
    if (method === "GET" && (x = p.match(/^\/compare\/(\w+)\.\.\.(\w+)$/))) return [200, {commits: chain(x[1], x[2]).map(view)}];
    if (method === "GET" && p === "/commits") return [200, chain(null, st.head).reverse().slice(0, 12).map(view)];
    return [404, {message: `No mock for ${method} ${p}`}];
  };
  return st;
}

export async function routeGitHub(context, st){
  const cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "Authorization, Content-Type, Accept", "access-control-allow-methods": "GET, POST, PATCH, OPTIONS"};
  await context.route("https://api.github.com/**", async route => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({status: 204, headers: cors});
    let body = null; try { body = req.postDataJSON(); } catch {}
    const [status, json] = st.handle(req.method(), new URL(req.url()), body, req.headers());
    await route.fulfill({status, headers: {...cors, "content-type": "application/json"}, body: JSON.stringify(json)});
  });
}

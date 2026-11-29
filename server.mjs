import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, 'public');
const dataDir = path.join(root, '.data');
const dataFile = path.join(dataDir, 'hook.json');
const port = Number(process.env.PORT || 5180);
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 60_000;
const rate = new Map();

const topics = [
  { slug: 'cybersecurity', label: 'Cybersecurity', short: 'Security', color: '#f47f63', keywords: ['security', 'cyber', 'vulnerability', 'exploit', 'malware', 'ransomware', 'privacy', 'cve', 'patch', 'breach', 'threat', 'cisa'] },
  { slug: 'ai-ml', label: 'AI & machine learning', short: 'AI + ML', color: '#9278ee', keywords: ['ai', 'artificial intelligence', 'machine learning', 'model', 'llm', 'inference', 'training', 'research', 'neural', 'openai', 'anthropic', 'gemini'] },
  { slug: 'software', label: 'Software development', short: 'Software', color: '#49bba2', keywords: ['developer', 'software', 'programming', 'github', 'open source', 'javascript', 'typescript', 'python', 'framework', 'code'] },
  { slug: 'cloud', label: 'Cloud & infrastructure', short: 'Cloud', color: '#62aee9', keywords: ['cloud', 'aws', 'azure', 'google cloud', 'infrastructure', 'network', 'server', 'kubernetes'] },
  { slug: 'devops', label: 'DevOps & platform', short: 'DevOps', color: '#dfa24e', keywords: ['devops', 'platform', 'deployment', 'reliability', 'observability', 'ci/cd', 'sre', 'operations'] },
  { slug: 'data', label: 'Data & databases', short: 'Data', color: '#56ad78', keywords: ['database', 'data', 'postgres', 'sql', 'analytics', 'warehouse', 'vector database'] },
  { slug: 'chips', label: 'Chips & hardware', short: 'Hardware', color: '#d9759f', keywords: ['chip', 'semiconductor', 'gpu', 'hardware', 'processor', 'device', 'silicon'] },
  { slug: 'robotics', label: 'Robotics & autonomy', short: 'Robotics', color: '#db8a55', keywords: ['robot', 'robotics', 'autonomous', 'drone', 'embedded'] },
  { slug: 'startups', label: 'Startups & business', short: 'Startups', color: '#c3a64f', keywords: ['startup', 'funding', 'acquisition', 'business', 'venture', 'revenue', 'company', 'market'] },
  { slug: 'open-source', label: 'Open source', short: 'Open source', color: '#46a98d', keywords: ['open source', 'opensource', 'maintainer', 'repository', 'license', 'github'] },
  { slug: 'research', label: 'Research & science', short: 'Research', color: '#8f81c8', keywords: ['research', 'paper', 'study', 'benchmark', 'science', 'arxiv', 'lab'] },
  { slug: 'consumer-tech', label: 'Consumer technology', short: 'Consumer tech', color: '#4ba8bc', keywords: ['consumer', 'phone', 'device', 'app', 'product', 'gadget', 'browser'] }
];

const sources = [
  { id: 'cisa', name: 'CISA Alerts', url: 'https://www.cisa.gov/news-events/alerts.xml', tier: 'primary', topics: ['cybersecurity'], weight: 1 },
  { id: 'cloudflare', name: 'Cloudflare Blog', url: 'https://blog.cloudflare.com/rss/', tier: 'primary', topics: ['cybersecurity', 'cloud', 'devops', 'software'], weight: 0.92 },
  { id: 'github', name: 'GitHub Blog', url: 'https://github.blog/feed/', tier: 'primary', topics: ['software', 'open-source', 'devops', 'ai-ml'], weight: 0.91 },
  { id: 'aws', name: 'AWS News Blog', url: 'https://aws.amazon.com/blogs/aws/feed/', tier: 'primary', topics: ['cloud', 'ai-ml', 'data', 'devops'], weight: 0.9 },
  { id: 'microsoft-security', name: 'Microsoft Security Blog', url: 'https://www.microsoft.com/en-us/security/blog/feed/', tier: 'primary', topics: ['cybersecurity', 'ai-ml'], weight: 0.9 },
  { id: 'google-research', name: 'Google Research', url: 'https://research.google/blog/rss/', tier: 'primary', topics: ['ai-ml', 'research'], weight: 0.9 },
  { id: 'arstechnica', name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index', tier: 'editorial', topics: ['software', 'ai-ml', 'research', 'chips', 'consumer-tech'], weight: 0.82 },
  { id: 'bleepingcomputer', name: 'BleepingComputer', url: 'https://www.bleepingcomputer.com/feed/', tier: 'editorial', topics: ['cybersecurity', 'software'], weight: 0.8 },
  { id: 'techcrunch', name: 'TechCrunch', url: 'https://techcrunch.com/feed/', tier: 'editorial', topics: ['startups', 'ai-ml', 'software', 'chips', 'consumer-tech'], weight: 0.78 }
];

const demoStories = [
  { id: 'demo-security', title: 'A quick way to judge whether a security advisory needs your attention', description: 'A sample card showing how HOOK can put the affected systems, urgency, and publisher context in one place. Connect to live feeds to replace these examples with current reporting.', source: 'HOOK demo desk', sourceId: 'demo', url: '#demo-security', topics: ['cybersecurity'], publishedAt: new Date(Date.now() - 2 * 3600_000).toISOString(), status: 'demo', reason: 'Example only · not a live advisory' },
  { id: 'demo-ai', title: 'What to check before a new AI model changes your workflow', description: 'A sample AI and ML story card with room for the original research or release, what changed, and who it matters to.', source: 'HOOK demo desk', sourceId: 'demo', url: '#demo-ai', topics: ['ai-ml', 'research'], publishedAt: new Date(Date.now() - 5 * 3600_000).toISOString(), status: 'demo', reason: 'Example only · not a current release' },
  { id: 'demo-software', title: 'The small release checklist that prevents a long incident', description: 'A sample developer story showing how a short explanation can make an engineering update easier to act on.', source: 'HOOK demo desk', sourceId: 'demo', topics: ['software', 'devops'], publishedAt: new Date(Date.now() - 9 * 3600_000).toISOString(), status: 'demo', reason: 'Example only · not breaking news' },
  { id: 'demo-data', title: 'How to read a database change before it affects your project', description: 'A sample data story. HOOK keeps the original publisher link and ranks items using your selected topics and feedback.', source: 'HOOK demo desk', sourceId: 'demo', url: '#demo-data', topics: ['data', 'cloud'], publishedAt: new Date(Date.now() - 13 * 3600_000).toISOString(), status: 'demo', reason: 'Example only · not a live update' }
];

function blankStore() {
  return { version: 1, users: [], articles: [], comments: [], follows: {}, notifications: [], sourceStatus: {}, lastSyncAt: null };
}
fs.mkdirSync(dataDir, { recursive: true });
if (!fs.existsSync(dataFile)) fs.writeFileSync(dataFile, JSON.stringify(blankStore(), null, 2));
let store;
try { store = { ...blankStore(), ...JSON.parse(fs.readFileSync(dataFile, 'utf8')) }; }
catch { store = blankStore(); }
let sessionKey;
const keyFile = path.join(dataDir, 'session.key');
if (fs.existsSync(keyFile)) sessionKey = fs.readFileSync(keyFile);
else {
  sessionKey = crypto.randomBytes(48);
  fs.writeFileSync(keyFile, sessionKey, { mode: 0o600 });
}

function persist() {
  const tmp = `${dataFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
  fs.renameSync(tmp, dataFile);
}
function id() { return crypto.randomUUID(); }
function clean(value, max = 500) { return String(value ?? '').replace(/[<>\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); }
function canonical(url) {
  try {
    const u = new URL(url);
    if (!['http:', 'https:'].includes(u.protocol)) return '';
    u.hash = '';
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_cid|mc_eid)/i.test(k)) u.searchParams.delete(k);
    return u.href;
  } catch { return ''; }
}
function safeDecode(text = '') {
  return text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)));
}
function plain(text = '') { return clean(safeDecode(text).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' '), 900); }
function tagValue(block, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  return block.match(re)?.[1] || '';
}
function detectTopics(title, description, preferred = []) {
  const text = `${title} ${description}`.toLowerCase();
  const matches = topics.map(t => ({ slug: t.slug, score: t.keywords.reduce((sum, kw) => sum + (text.includes(kw) ? 1 : 0), 0) }))
    .filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map(x => x.slug);
  return matches.length ? matches : (preferred.length ? preferred.slice(0, 2) : ['software']);
}
function parseFeed(xml, source) {
  const entries = xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];
  const parsed = [];
  for (const entry of entries.slice(0, 40)) {
    const title = plain(tagValue(entry, 'title'));
    const linkMatch = entry.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i);
    const link = canonical(linkMatch?.[1] || plain(tagValue(entry, 'link')));
    if (!title || !link) continue;
    const desc = plain(tagValue(entry, 'description') || tagValue(entry, 'summary') || tagValue(entry, 'content:encoded'));
    const dateRaw = plain(tagValue(entry, 'pubDate') || tagValue(entry, 'published') || tagValue(entry, 'updated') || tagValue(entry, 'dc:date'));
    const parsedDate = Date.parse(dateRaw);
    const publishedAt = Number.isFinite(parsedDate) ? new Date(parsedDate).toISOString() : new Date().toISOString();
    parsed.push({ title, description: desc.slice(0, 600), link, publishedAt, topics: detectTopics(title, desc, source.topics) });
  }
  return parsed;
}
function now() { return new Date().toISOString(); }
function publicUser(user) {
  if (!user) return null;
  return { id: user.id, handle: user.handle, displayName: user.displayName, bio: user.bio || '', interests: user.interests || [], createdAt: user.createdAt, avatar: user.avatar || '#8172df' };
}
function signed(payload) { return crypto.createHmac('sha256', sessionKey).update(payload).digest('base64url'); }
function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) cookies[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return cookies;
}
function currentUser(req) {
  try {
    const value = parseCookies(req.headers.cookie).hook_session;
    if (!value) return null;
    const [userId, exp, sig] = value.split('.');
    if (!userId || !exp || !sig || Number(exp) < Date.now()) return null;
    const expected = Buffer.from(signed(`${userId}.${exp}`));
    const received = Buffer.from(sig);
    if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) return null;
    return store.users.find(u => u.id === userId) || null;
  } catch { return null; }
}
function setSession(res, user) {
  const payload = `${user.id}.${Date.now() + SESSION_MS}`;
  res.setHeader('Set-Cookie', `hook_session=${encodeURIComponent(`${payload}.${signed(payload)}`)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}`);
}
function clearSession(res) { res.setHeader('Set-Cookie', 'hook_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); }
function reply(res, code, body, headers = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}
function fail(res, code, message) { return reply(res, code, { error: message }); }
function requireUser(req, res) {
  const user = currentUser(req);
  if (!user) fail(res, 401, 'Sign in to continue.');
  return user;
}
async function bodyJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 64_000) throw Object.assign(new Error('Request is too large.'), { status: 413 });
  }
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw Object.assign(new Error('Invalid JSON body.'), { status: 400 }); }
}
function allowedRequest(req, res) {
  const origin = req.headers.origin;
  if (origin) {
    try {
      const parsed = new URL(origin);
      if (parsed.host !== req.headers.host || !['http:', 'https:'].includes(parsed.protocol)) return fail(res, 403, 'Request origin not allowed.');
    } catch { return fail(res, 403, 'Request origin not allowed.'); }
  }
  return true;
}
function limited(req, res, key, max, windowMs = RATE_WINDOW_MS) {
  const ip = req.socket.remoteAddress || 'local';
  const nowMs = Date.now();
  const k = `${ip}:${key}`;
  let entry = rate.get(k);
  if (!entry || nowMs > entry.until) { entry = { count: 0, until: nowMs + windowMs }; rate.set(k, entry); }
  entry.count++;
  if (entry.count > max) return fail(res, 429, 'A little too fast. Try again shortly.');
  return true;
}
function safeScore(article, user) {
  const ageHours = Math.max(0, (Date.now() - Date.parse(article.publishedAt || now())) / 3_600_000);
  const freshness = Math.exp(-ageHours / 72);
  const interests = user?.interests || [];
  const overlap = article.topics.filter(t => interests.includes(t)).length;
  const topicScore = article.topics.length ? Math.min(1, overlap / Math.min(2, article.topics.length)) : 0.25;
  const text = `${article.title} ${article.description}`.toLowerCase();
  const impactScore = /critical|zero.day|actively exploit|security advisory|breach|patch|launch|released|release|available now|acquisition|recall|policy|regulation|breaking/.test(text) ? 1 : 0.45;
  const source = sources.find(s => s.id === article.sourceId);
  const credibility = source?.weight ?? 0.68;
  const likes = article.likes?.length || 0;
  const engagement = Math.min(1, likes / 30);
  const feedback = user ? (user.feedback || {})[article.id] : null;
  const score = Math.max(0, 0.42 * topicScore + 0.24 * freshness + 0.19 * impactScore + 0.10 * credibility + 0.05 * engagement + (feedback === 'more' ? 0.08 : 0) - (feedback === 'less' ? 0.45 : 0));
  const reasons = [];
  if (overlap) reasons.push(`${article.topics.filter(t => interests.includes(t)).map(t => topics.find(x => x.slug === t)?.short || t).join(' + ')} match`);
  if (ageHours < 24) reasons.push(ageHours < 1 ? 'Published recently' : 'Fresh today');
  if (source?.tier === 'primary') reasons.push('Publisher source');
  if (feedback === 'more') reasons.push('You asked for more like this');
  return { score, reasons: reasons.slice(0, 3) };
}
function makeFeed(user, mode = 'for-you', topicFilter = '') {
      const real = store.articles.map(a => ({ ...a, status: 'live', likes: a.likes || [], liked: user ? (user.likes || []).includes(a.id) : false, saved: user ? user.saved?.includes(a.id) : false }));
  let rows = real.length ? real : demoStories.map(a => ({ ...a, likes: [], liked: Boolean(user?.likes?.includes(a.id)), saved: Boolean(user?.saved?.includes(a.id)) }));
  if (topicFilter) rows = rows.filter(a => (a.topics || []).includes(topicFilter));
  const scored = rows.map(a => ({ ...a, ...safeScore(a, user) }));
  if (mode === 'latest') scored.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  else if (mode === 'trending') scored.sort((a, b) => ((b.likes?.length || 0) + (b.commentsCount || 0)) - ((a.likes?.length || 0) + (a.commentsCount || 0)) || b.score - a.score);
  else scored.sort((a, b) => b.score - a.score || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const diversity = [];
  const pickedCounts = {};
  for (const article of scored) {
    const mainTopic = article.topics?.[0] || 'other';
    const repeated = (pickedCounts[mainTopic] || 0) >= 2;
    if (repeated && diversity.length < 10) diversity.push({ ...article, score: article.score * 0.82 });
    else diversity.push(article);
    pickedCounts[mainTopic] = (pickedCounts[mainTopic] || 0) + 1;
  }
  return diversity.map(article => ({ ...article, score: Math.round(article.score * 100), author: user?.handle || '' }));
}
function hydrateComments() {
  const counts = {};
  for (const c of store.comments) counts[c.articleId] = (counts[c.articleId] || 0) + 1;
  return counts;
}
function findArticle(articleId) {
  const article = store.articles.find(a => a.id === articleId);
  if (article) return article;
  return demoStories.find(a => a.id === articleId) || null;
}
function pushNotification(to, kind, text, href = '/') {
  store.notifications.unshift({ id: id(), userId: to, kind, text, href, createdAt: now(), read: false });
  store.notifications = store.notifications.slice(0, 2000);
}
function xmlEntries(xml, source) {
  return parseFeed(xml, source).map(item => ({
    id: crypto.createHash('sha256').update(item.link).digest('hex').slice(0, 20),
    title: item.title,
    description: item.description,
    source: source.name,
    sourceId: source.id,
    tier: source.tier,
    url: item.link,
    topics: item.topics,
    publishedAt: item.publishedAt,
    firstSeenAt: now(),
    likes: [],
    commentsCount: 0
  }));
}
let syncInProgress = false;
async function syncAll(force = false) {
  if (syncInProgress) return { busy: true };
  const last = store.lastSyncAt ? Date.parse(store.lastSyncAt) : 0;
  if (!force && last && Date.now() - last < 45 * 60_000) return { skipped: true };
  syncInProgress = true;
  const statuses = {};
  let fresh = 0;
  try {
    const results = await Promise.allSettled(sources.map(async source => {
      const response = await fetch(source.url, { headers: { 'user-agent': 'HOOK-local-news-reader/1.0 (+RSS; source links retained)' }, signal: AbortSignal.timeout(8000), redirect: 'follow' });
      if (!response.ok) throw new Error(`Publisher returned HTTP ${response.status}`);
      const xml = await response.text();
      if (xml.length > 2_000_000) throw new Error('Feed is larger than the 2 MB safety limit.');
      const items = xmlEntries(xml, source);
      return { source, items };
    }));
    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      const source = sources[i];
      if (result.status === 'fulfilled') {
        const { items } = result.value;
        const byUrl = new Set(store.articles.map(a => a.url));
        const titles = new Set(store.articles.map(a => a.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()));
        for (const item of items) {
          const normTitle = item.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
          if (byUrl.has(item.url) || titles.has(normTitle)) continue;
          store.articles.push(item); byUrl.add(item.url); titles.add(normTitle); fresh++;
        }
        statuses[source.id] = { ok: true, count: items.length, lastSuccessAt: now(), error: '' };
      } else {
        const reason = result.reason;
        statuses[source.id] = { ok: false, count: 0, lastErrorAt: now(), error: clean(reason?.message || 'Feed unavailable', 180) };
      }
    }
    store.articles.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    store.articles = store.articles.slice(0, 1500);
    store.sourceStatus = { ...store.sourceStatus, ...statuses };
    store.lastSyncAt = now();
    persist();
    return { fresh, sources: statuses };
  } finally { syncInProgress = false; }
}

async function route(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || `127.0.0.1:${port}`}`);
  const pathname = decodeURIComponent(url.pathname);
  const method = req.method || 'GET';
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  if (pathname.startsWith('/api/') && method !== 'GET' && method !== 'HEAD' && !allowedRequest(req, res)) return;
  try {
    if (pathname === '/api/health' && method === 'GET') return reply(res, 200, { ok: true, app: 'HOOK', liveStories: store.articles.length, syncedAt: store.lastSyncAt });
    if (pathname === '/api/bootstrap' && method === 'GET') {
      const user = currentUser(req);
      const counts = hydrateComments();
      const feed = makeFeed(user, url.searchParams.get('mode') || 'for-you', url.searchParams.get('topic') || '');
      for (const item of feed) item.commentsCount = counts[item.id] || 0;
      const people = store.users.filter(u => u.id !== user?.id).slice(0, 8).map(u => ({ ...publicUser(u), following: Boolean(user && (store.follows[user.id] || []).includes(u.id)) }));
      const notifications = user ? store.notifications.filter(n => n.userId === user.id).slice(0, 8).map(n => ({ ...n, read: Boolean(n.read) })) : [];
      return reply(res, 200, { user: publicUser(user), topics, sources: sources.map(s => ({ id: s.id, name: s.name, tier: s.tier, status: store.sourceStatus[s.id] || null })), feed, people, notifications, liveCount: store.articles.length, demo: store.articles.length === 0, syncInProgress, lastSyncAt: store.lastSyncAt });
    }
    if (pathname === '/api/feed' && method === 'GET') {
      const user = currentUser(req);
      const counts = hydrateComments();
      const feed = makeFeed(user, url.searchParams.get('mode') || 'for-you', url.searchParams.get('topic') || '');
      for (const item of feed) item.commentsCount = counts[item.id] || 0;
      return reply(res, 200, { feed, demo: store.articles.length === 0 });
    }
    if (pathname === '/api/search' && method === 'GET') {
      const q = clean(url.searchParams.get('q'), 90).toLowerCase();
      if (!q) return reply(res, 200, { results: [] });
      const feed = makeFeed(currentUser(req), 'latest');
      const results = feed.filter(a => `${a.title} ${a.description} ${a.source} ${a.topics.join(' ')}`.toLowerCase().includes(q)).slice(0, 24);
      const members = store.users.filter(u => `${u.handle} ${u.displayName} ${u.bio}`.toLowerCase().includes(q)).slice(0, 8).map(publicUser);
      return reply(res, 200, { results, members });
    }
    if (pathname === '/api/auth/register' && method === 'POST') {
      if (!limited(req, res, 'auth', 10, 15 * 60_000)) return;
      const body = await bodyJson(req);
      const email = clean(body.email, 150).toLowerCase();
      const handle = clean(body.handle, 24).toLowerCase().replace(/[^a-z0-9_]/g, '');
      const displayName = clean(body.displayName, 50);
      const password = String(body.password || '');
      const interests = [...new Set((Array.isArray(body.interests) ? body.interests : []).filter(slug => topics.some(t => t.slug === slug)))].slice(0, 8);
      if (!/^\S+@\S+\.\S+$/.test(email)) return fail(res, 400, 'Enter a valid email address.');
      if (handle.length < 3) return fail(res, 400, 'Your handle needs at least 3 letters or numbers.');
      if (displayName.length < 2) return fail(res, 400, 'Enter a display name.');
      if (password.length < 10) return fail(res, 400, 'Use a password with at least 10 characters.');
      if (store.users.some(u => u.email === email || u.handle === handle)) return fail(res, 409, 'That email or handle is already in use.');
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.scryptSync(password, salt, 64).toString('hex');
      const user = { id: id(), email, handle, displayName, bio: '', salt, hash, interests: interests.length ? interests : ['cybersecurity', 'ai-ml', 'software'], saved: [], likes: [], feedback: {}, createdAt: now(), avatar: ['#8172df', '#e88161', '#479d94', '#6e95d6'][store.users.length % 4] };
      store.users.push(user); store.follows[user.id] = []; persist(); setSession(res, user);
      return reply(res, 201, { user: publicUser(user) });
    }
    if (pathname === '/api/auth/login' && method === 'POST') {
      if (!limited(req, res, 'auth', 10, 15 * 60_000)) return;
      const body = await bodyJson(req);
      const email = clean(body.email, 150).toLowerCase();
      const password = String(body.password || '');
      const user = store.users.find(u => u.email === email);
      const salt = user?.salt || 'hook-fixed-time-salt';
      const hash = crypto.scryptSync(password, salt, 64);
      const expected = Buffer.from(user?.hash || crypto.scryptSync('not-a-password', salt, 64).toString('hex'), 'hex');
      if (!user || !crypto.timingSafeEqual(hash, expected)) return fail(res, 401, 'Email or password doesn’t match.');
      setSession(res, user);
      return reply(res, 200, { user: publicUser(user) });
    }
    if (pathname === '/api/auth/logout' && method === 'POST') { clearSession(res); return reply(res, 200, { ok: true }); }
    if (pathname === '/api/profile' && method === 'PUT') {
      const user = requireUser(req, res); if (!user) return;
      const body = await bodyJson(req);
      if (body.displayName !== undefined) user.displayName = clean(body.displayName, 50) || user.displayName;
      if (body.bio !== undefined) user.bio = clean(body.bio, 160);
      if (Array.isArray(body.interests)) user.interests = [...new Set(body.interests.filter(slug => topics.some(t => t.slug === slug)))].slice(0, 8);
      persist(); return reply(res, 200, { user: publicUser(user) });
    }
    if (pathname === '/api/sync' && method === 'POST') {
      if (!limited(req, res, 'sync', 2, 60_000)) return;
      const result = await syncAll(true);
      return reply(res, 200, { ...result, liveCount: store.articles.length, demo: store.articles.length === 0, lastSyncAt: store.lastSyncAt });
    }
    const reactionMatch = pathname.match(/^\/api\/articles\/([\w-]+)\/reaction$/);
    if (reactionMatch && method === 'POST') {
      const user = requireUser(req, res); if (!user) return;
      const article = findArticle(reactionMatch[1]); if (!article) return fail(res, 404, 'Story not found.');
      const body = await bodyJson(req);
      const action = body.action;
      if (!['like', 'save', 'more', 'less'].includes(action)) return fail(res, 400, 'Unknown feedback action.');
      if (action === 'like') {
        user.likes = user.likes || [];
        user.likes = user.likes.includes(article.id) ? user.likes.filter(x => x !== article.id) : [...user.likes, article.id];
        if (article.status !== 'demo') {
          article.likes = article.likes || [];
          article.likes = article.likes.includes(user.id) ? article.likes.filter(x => x !== user.id) : [...article.likes, user.id];
        }
      }
      if (action === 'save') user.saved = user.saved.includes(article.id) ? user.saved.filter(x => x !== article.id) : [...user.saved, article.id];
      if (action === 'more' || action === 'less') user.feedback[article.id] = user.feedback[article.id] === action ? '' : action;
      persist();
      return reply(res, 200, { liked: user.likes.includes(article.id), saved: user.saved.includes(article.id), feedback: user.feedback[article.id] || '', likes: article.likes?.length || 0 });
    }
    const commentsMatch = pathname.match(/^\/api\/articles\/([\w-]+)\/comments$/);
    if (commentsMatch && method === 'GET') {
      const articleId = commentsMatch[1];
      const comments = store.comments.filter(c => c.articleId === articleId).slice(-60).map(c => ({ ...c, member: publicUser(store.users.find(u => u.id === c.userId)) }));
      return reply(res, 200, { comments });
    }
    if (commentsMatch && method === 'POST') {
      const user = requireUser(req, res); if (!user) return;
      if (!limited(req, res, 'comment', 20)) return;
      const article = findArticle(commentsMatch[1]); if (!article) return fail(res, 404, 'Story not found.');
      const body = await bodyJson(req);
      const text = clean(body.text, 500);
      if (text.length < 2) return fail(res, 400, 'Write a little more before posting.');
      if ((text.match(/https?:\/\//gi) || []).length > 1) return fail(res, 400, 'Comments can include at most one link.');
      const comment = { id: id(), articleId: article.id, userId: user.id, text, createdAt: now() };
      store.comments.push(comment); persist();
      return reply(res, 201, { comment: { ...comment, member: publicUser(user) } });
    }
    const followMatch = pathname.match(/^\/api\/people\/([\w-]+)\/follow$/);
    if (followMatch && method === 'POST') {
      const user = requireUser(req, res); if (!user) return;
      const target = store.users.find(u => u.handle === followMatch[1]);
      if (!target || target.id === user.id) return fail(res, 404, 'Member not found.');
      const following = new Set(store.follows[user.id] || []);
      if (following.has(target.id)) following.delete(target.id); else { following.add(target.id); pushNotification(target.id, 'follow', `@${user.handle} started following you.`); }
      store.follows[user.id] = [...following]; persist();
      return reply(res, 200, { following: following.has(target.id) });
    }
    if (pathname === '/api/notifications/read' && method === 'POST') {
      const user = requireUser(req, res); if (!user) return;
      for (const n of store.notifications) if (n.userId === user.id) n.read = true;
      persist(); return reply(res, 200, { ok: true });
    }
    if (pathname === '/api/reports' && method === 'POST') {
      const user = requireUser(req, res); if (!user) return;
      const body = await bodyJson(req);
      const article = findArticle(body.articleId);
      if (!article) return fail(res, 404, 'Story not found.');
      pushNotification(user.id, 'report', 'Thanks for flagging this. Your report is saved for review.');
      persist(); return reply(res, 201, { ok: true });
    }
    if (pathname === '/api/people' && method === 'GET') {
      const user = currentUser(req);
      const people = store.users.filter(u => u.id !== user?.id).slice(0, 30).map(u => ({ ...publicUser(u), following: Boolean(user && (store.follows[user.id] || []).includes(u.id)) }));
      return reply(res, 200, { people });
    }
    if (pathname === '/api/saved' && method === 'GET') {
      const user = requireUser(req, res); if (!user) return;
      const saved = new Set(user.saved || []);
      const all = makeFeed(user, 'latest');
      return reply(res, 200, { feed: all.filter(a => saved.has(a.id)) });
    }
    if (pathname === '/api/profile' && method === 'GET') {
      const user = currentUser(req);
      const handle = url.searchParams.get('handle');
      const profile = handle ? store.users.find(u => u.handle === handle) : user;
      if (!profile) return fail(res, 404, 'Profile not found.');
      return reply(res, 200, { profile: publicUser(profile), isMe: user?.id === profile.id, following: Boolean(user && (store.follows[user.id] || []).includes(profile.id)), savedCount: profile.saved?.length || 0 });
    }
    if (pathname === '/api/share' && method === 'POST') {
      const user = requireUser(req, res); if (!user) return;
      const body = await bodyJson(req);
      const article = findArticle(body.articleId);
      if (!article) return fail(res, 404, 'Story not found.');
      for (const follower of store.users) if ((store.follows[follower.id] || []).includes(user.id)) pushNotification(follower.id, 'share', `@${user.handle} shared “${article.title}”`, '/following');
      persist(); return reply(res, 201, { ok: true });
    }
    if (pathname.startsWith('/api/')) return fail(res, 404, 'API route not found.');
    if (method !== 'GET' && method !== 'HEAD') return fail(res, 405, 'Method not allowed.');
    const requested = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const full = path.resolve(publicDir, requested);
    if (full !== publicDir && !full.startsWith(publicDir + path.sep)) return fail(res, 403, 'File path not allowed.');
    let file = full;
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(publicDir, 'index.html');
    const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': path.extname(file) === '.html' ? 'no-cache' : 'public, max-age=300' });
    fs.createReadStream(file).pipe(res);
  } catch (error) {
    if (!res.headersSent) fail(res, error?.status || 500, error?.status ? error.message : 'Something went wrong. Try again.');
    else res.destroy();
    if (!error?.status) console.error('[hook]', error?.stack || error);
  }
}

const bindHosts = process.env.HOST ? [process.env.HOST] : ['127.0.0.1', '::1'];
const servers = [];
let started = false;
for (const address of bindHosts) {
  const server = http.createServer((req, res) => {
    res.removeHeader('X-Powered-By');
    void route(req, res);
  });
  servers.push(server);
  server.on('listening', () => {
    if (started) return;
    started = true;
    console.log(`HOOK is ready at http://localhost:${port}`);
    console.log('Listening on loopback only. Live RSS sync is running in the background.');
    void syncAll(false).catch(err => console.error('[hook sync]', err?.message || err));
  });
  server.on('error', err => {
    if (['EADDRNOTAVAIL', 'EAFNOSUPPORT'].includes(err.code)) console.warn(`[hook] ${address} unavailable; continuing with other loopback listener.`);
    else { console.error(`[hook] ${address}: ${err.message}`); if (!started) process.exitCode = 1; }
  });
  server.listen(port, address);
}
process.on('SIGINT', () => { for (const server of servers) if (server.listening) server.close(); process.exit(0); });
process.on('SIGTERM', () => { for (const server of servers) if (server.listening) server.close(); process.exit(0); });

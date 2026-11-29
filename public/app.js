const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const app = { state: null, mode: 'for-you', view: 'home', topic: '', search: '', busy: false, authMode: 'register', selectedInterests: new Set(['cybersecurity', 'ai-ml', 'software']), commentsOpen: new Set(), openMenu: '' };
const icon = (name) => {
  const common = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const paths = {
    heart: '<path d="M20.8 8.7c0 5-8.8 11-8.8 11S3.2 13.7 3.2 8.7a4.6 4.6 0 0 1 8.8-1.8 4.6 4.6 0 0 1 8.8 1.8Z"/>',
    comment: '<path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.7 8.7 0 0 1-3.2-.6L4 20l1.7-4.1A7.3 7.3 0 0 1 4 11.5 7.5 7.5 0 0 1 12 4a7.5 7.5 0 0 1 8 7.5Z"/><path d="M8 11h.01M12 11h.01M16 11h.01"/>',
    bookmark: '<path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-3.6L6 21z"/>',
    share: '<path d="M12 15V3m-4 4 4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
    spark: '<path d="m12 2 1.8 7.2L21 12l-7.2 2.8L12 22l-1.8-7.2L3 12l7.2-2.8L12 2Z"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    external: '<path d="M14 4h6v6m0-6-9 9"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/>',
    x: '<path d="m18 6-12 12M6 6l12 12"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'
  };
  return `<svg ${common}>${paths[name] || paths.spark}</svg>`;
};
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const topicInfo = slug => app.state?.topics?.find(t => t.slug === slug) || { slug, short: slug, label: slug, color: '#aaa' };
const initials = name => String(name || 'G').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
const displayDate = value => {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(value)) / 60000));
  if (!Number.isFinite(minutes)) return 'Date not supplied';
  if (minutes < 2) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
};
const dayLabel = () => new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()).toUpperCase();
const api = async (url, options = {}) => {
  const response = await fetch(url, { credentials: 'same-origin', ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Couldn’t complete that request (${response.status}).`);
  return data;
};
const toast = text => {
  const region = $('#toast-region');
  const node = document.createElement('div'); node.className = 'toast'; node.textContent = text;
  region.append(node); setTimeout(() => node.remove(), 3200);
};
const modal = markup => { $('#modal-root').innerHTML = markup; };
const closeModal = () => { $('#modal-root').innerHTML = ''; };
const emptyState = (symbol, title, text, action = '') => `<div class="empty-state"><div class="empty-icon">${symbol}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;

async function refreshBootstrap() {
  app.state = await api(`/api/bootstrap?mode=${encodeURIComponent(app.mode)}&topic=${encodeURIComponent(app.topic)}`);
  renderShell();
  await refreshView();
}
async function refreshView() {
  if (!app.state) return;
  if (app.view === 'saved') {
    if (!app.state.user) { renderAuthRequired('Your saved stories live here.', 'Create a free local profile to keep your reads.'); return; }
    try { const result = await api('/api/saved'); app.state.feed = result.feed; app.state.demo = result.demo; renderFeed(); }
    catch (e) { toast(e.message); }
  } else if (app.view === 'following') renderFollowing();
  else if (app.view === 'activity') renderActivity();
  else if (app.view === 'search') await runSearch(app.search, false);
  else {
    const mode = app.view === 'latest' || app.view === 'trending' ? app.view : app.mode;
    app.mode = mode;
    try {
      const params = new URLSearchParams({ mode, topic: app.topic });
      const result = await api(`/api/feed?${params}`);
      app.state.feed = result.feed; app.state.demo = result.demo;
      renderFeed();
    } catch (e) { toast(e.message); }
  }
}
function renderShell() {
  const s = app.state;
  $('#today-label').textContent = dayLabel();
  const user = s.user;
  $('#rail-name').textContent = user?.displayName || 'Guest reader';
  $('#rail-handle').textContent = user ? `@${user.handle}` : 'Find your signal';
  $('#rail-avatar').textContent = initials(user?.displayName || 'Guest');
  $('#top-avatar').textContent = initials(user?.displayName || 'G');
  if (user?.avatar) { $('#rail-avatar').style.background = user.avatar; $('#top-avatar').parentElement.style.background = user.avatar; }
  else { $('#rail-avatar').style.background = ''; $('#top-avatar').parentElement.style.background = ''; }
  $('#notice-dot').parentElement.classList.toggle('has-notice', (s.notifications || []).some(n => !n.read));
  $('#topic-nav').innerHTML = s.topics.map(t => `<button class="topic-link ${app.topic === t.slug ? 'selected' : ''}" data-topic="${esc(t.slug)}" style="--topic-color:${esc(t.color)}"><i class="topic-dot"></i><span>${esc(t.short)}</span><span class="topic-arrow">↗</span></button>`).join('');
  $$('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.view === app.view || (n.dataset.view === 'home' && app.view === 'home')));
  $$('.mobile-nav button[data-view]').forEach(n => n.classList.toggle('active', n.dataset.view === app.view || (n.dataset.view === 'home' && app.view === 'home')));
  const titles = { home: ['The signal,<br><em>sorted.</em>', 'A little less noise. A lot more of what matters to you.', 'YOUR DAILY SIGNAL'], latest: ['Fresh off<br><em>the wire.</em>', 'The latest stories from the sources you follow.', 'RIGHT NOW'], trending: ['The stories<br><em>moving.</em>', 'What’s gathering attention across your topics.', 'THE PULSE'], saved: ['Keep the<br><em>good ones.</em>', 'Your reading list, ready when you are.', 'YOUR LIBRARY'], following: ['Smart people.<br><em>Better signals.</em>', 'Follow curious minds and see what they’re sharing.', 'YOUR PEOPLE'], activity: ['Your signal,<br><em>in motion.</em>', 'A quiet look at how you shape your feed.', 'YOUR IMPACT'], search: ['Find the<br><em>signal.</em>', 'Search stories, topics, and members.', 'SEARCH'] };
  const bits = titles[app.view] || titles.home;
  $('#page-title').innerHTML = bits[0]; $('#page-subtitle').textContent = bits[1]; $('#feed-eyebrow').textContent = app.topic ? `TOPIC · ${topicInfo(app.topic).label.toUpperCase()}` : bits[2];
  $$('.feed-tab').forEach(tab => tab.classList.toggle('selected', tab.dataset.mode === app.mode));
  renderRight();
}
function renderRight() {
  const state = app.state;
  const interests = state.user?.interests || ['cybersecurity', 'ai-ml', 'software'];
  const score = Math.min(99, Math.max(38, 42 + interests.length * 6 + Math.min(20, (state.liveCount || 0) / 4)));
  $('#signal-score').textContent = `${Math.round(score)}%`;
  $('#signal-caption').textContent = state.user ? 'Getting sharper' : 'Taking shape';
  $('.signal-ring').style.background = `conic-gradient(var(--accent) ${score * 3.6}deg,var(--paper-2) 0)`;
  const values = interests.slice(0, 3).map((slug, i) => ({ topic: topicInfo(slug), value: Math.max(27, 76 - i * 19) }));
  $('#topic-progress').innerHTML = values.length ? values.map(x => `<div class="topic-progress"><span>${esc(x.topic.short)}</span><div class="progress-track"><i style="width:${x.value}%;--topic-color:${esc(x.topic.color)}"></i></div><em>${x.value}</em></div>`).join('') : '<div class="pulse-empty">Choose topics to tune your feed.</div>';
  const counts = {};
  for (const story of state.feed || []) for (const slug of story.topics || []) counts[slug] = (counts[slug] || 0) + 1;
  const pulse = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
  $('#pulse-list').innerHTML = pulse.length ? pulse.map(([slug, count], i) => `<div class="pulse-topic"><span class="rank">0${i + 1}</span><strong>${esc(topicInfo(slug).short)}</strong><span>${count} ${count === 1 ? 'story' : 'stories'}</span></div>`).join('') : '<div class="pulse-empty">A live feed will bring your topic pulse here.</div>';
  const people = state.people || [];
  $('#people-list').innerHTML = people.length ? people.slice(0, 3).map(person => personRow(person)).join('') : '<div class="pulse-empty">Create another HOOK profile to find people in your corner of tech.</div>';
  $('#feed-count').textContent = String(state.liveCount || (state.feed || []).length || '—');
}
function personRow(person) {
  return `<div class="person-row"><div class="person-avatar" style="background:${esc(person.avatar || '#8172df')}">${esc(initials(person.displayName))}</div><div class="person-copy"><strong>${esc(person.displayName)}</strong><span>@${esc(person.handle)}</span></div><button class="follow-button ${person.following ? 'following' : ''}" data-follow="${esc(person.handle)}">${person.following ? 'Following' : 'Follow +'}</button></div>`;
}
function storyCard(story, index) {
  const topic = topicInfo(story.topics?.[0] || 'software');
  const artClass = story.topics?.some(t => ['cybersecurity'].includes(t)) ? 'art-cyber' : story.topics?.some(t => ['ai-ml', 'research'].includes(t)) ? 'art-ai' : story.topics?.some(t => ['cloud', 'devops'].includes(t)) ? 'art-cloud' : story.topics?.some(t => ['data'].includes(t)) ? 'art-data' : story.topics?.some(t => ['startups'].includes(t)) ? 'art-startup' : 'art-research';
  const artText = topic.short.toUpperCase();
  const isDemo = story.status === 'demo';
  const commentsCount = story.commentsCount || 0;
  const sourceMark = (story.source || 'H').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const link = isDemo ? '#' : esc(story.url);
  const external = !isDemo ? 'target="_blank" rel="noopener noreferrer"' : '';
  const why = isDemo ? story.reason : (story.reasons || []).join(' · ') || 'A fresh story from your selected topics';
  return `<article class="story-card" data-story="${esc(story.id)}" style="animation-delay:${Math.min(index * 45, 180)}ms">
    <div class="story-head"><div class="source-avatar">${esc(sourceMark)}</div><div class="source-copy"><strong>${esc(story.source || 'Publisher')}${story.tier === 'primary' ? ' <i class="tier-mark" title="Publisher source"></i>' : ''}</strong><span>${isDemo ? 'HOOK sample · illustration' : `${esc(story.tier === 'primary' ? 'Publisher source' : 'Independent newsroom')} · ${esc(displayDate(story.publishedAt))}`}</span></div><span class="head-spacer"></span><span class="story-topic">${esc(topic.short)}</span><button class="story-more" data-menu="${esc(story.id)}" aria-label="Story options">···</button>${app.openMenu === story.id ? `<div class="menu-pop"><button data-report="${esc(story.id)}">Report story</button><button data-feedback="less" data-id="${esc(story.id)}">Show me less</button><button data-feedback="more" data-id="${esc(story.id)}">Show me more</button></div>` : ''}</div>
    <div class="story-body"><a class="story-title" href="${link}" ${external} ${isDemo ? 'data-demo-link="1"' : ''}>${esc(story.title)}</a><p class="story-description">${esc(story.description || 'Open the publisher link for the full story and context.')}</p><div class="story-meta"><span>${isDemo ? 'Sample content' : esc(displayDate(story.publishedAt))}</span><i class="meta-sep"></i><span>${esc(topic.label)}</span>${!isDemo ? `<i class="meta-sep"></i><a href="${link}" ${external}>Read source ${icon('external')}</a>` : ''}</div>${!isDemo && /critical|zero.day|actively exploit|security advisory|breach|patch|launch|released|available now|acquisition|recall|policy|regulation/i.test(story.title) ? '<div class="impact-pill"><i></i>May materially affect your work</div>' : ''}</div>
    <div class="story-art ${artClass}"><span class="art-kicker">${isDemo ? 'A HOOK SAMPLE' : esc(story.source || 'THE SIGNAL')}</span><span class="art-word">${isDemo ? 'A signal worth<br>knowing.' : esc(artText)}</span><span class="art-glyph">${esc(topic.short.slice(0,1))}</span></div>
    <div class="story-why"><button class="why-toggle" data-why="${esc(story.id)}">${icon('spark')} Why this is here <span>↴</span></button><div class="why-detail" id="why-${esc(story.id)}">${esc(why)}. Ranking is a transparent mix of topic match, freshness, publisher provenance, and your feedback. It is a guide, not a fact-check.</div></div>
    <div class="story-actions"><button class="action-button ${story.liked ? 'active' : ''}" data-action="like" data-id="${esc(story.id)}" aria-label="Like story">${icon('heart')}<span>${Number(story.likes?.length || 0) ? Number(story.likes.length) : 'Like'}</span></button><button class="action-button" data-comments="${esc(story.id)}">${icon('comment')}<span>${commentsCount ? `${commentsCount} discuss` : 'Discuss'}</span></button><button class="action-button save ${story.saved ? 'active' : ''}" data-action="save" data-id="${esc(story.id)}">${icon('bookmark')}<span>${story.saved ? 'Saved' : 'Save'}</span></button><span class="action-spacer"></span><button class="action-button" data-share="${esc(story.id)}">${icon('share')}<span>Share</span></button></div>
    <div class="comment-panel ${app.commentsOpen.has(story.id) ? 'open' : ''}" id="comments-${esc(story.id)}"><div class="comment-list" id="comment-list-${esc(story.id)}"><span class="pulse-empty">Loading conversation…</span></div><form class="comment-form" data-comment-form="${esc(story.id)}"><input name="text" maxlength="500" placeholder="Add something useful…" aria-label="Add a comment"><button type="submit">Post</button></form></div>
  </article>`;
}
function renderFeed() {
  const feed = app.state?.feed || [];
  const status = $('#feed-status');
  status.innerHTML = app.state.demo ? '<span class="status-live"><i></i> Sample view · waiting for live feeds</span><button class="text-link" data-open="sources" style="margin:0">View sources ↗</button>' : `<span class="status-live"><i></i> ${feed.length} stories · live sources</span><button class="text-link" data-open="sources" style="margin:0">${app.state.lastSyncAt ? `Updated ${esc(displayDate(app.state.lastSyncAt))}` : 'Source status'} ↗</button>`;
  let content = '';
  if (app.view === 'saved' && !feed.length) content = emptyState('⌑', 'Nothing saved yet', 'Save a story to come back to it whenever you like.');
  else if (!feed.length) content = emptyState('✳', 'Your feed is getting ready', 'Try another topic or catch up with the publishers to pull in stories.');
  if (app.state.demo && feed.length) content = `<div class="demo-warning"><strong>Local sample stories.</strong> These are clearly marked examples, not current reporting. Use <b>Catch up</b> to try the publisher feeds; if this computer has no internet access, the samples stay in place.</div>` + feed.map(storyCard).join('');
  else if (feed.length) content = feed.map(storyCard).join('');
  $('#story-feed').innerHTML = content;
  $('#feed-end').classList.toggle('visible', feed.length > 1 && !app.state.demo);
  $('#page-title').innerHTML = ({ home: 'The signal,<br><em>sorted.</em>', latest: 'Fresh off<br><em>the wire.</em>', trending: 'The stories<br><em>moving.</em>', saved: 'Keep the<br><em>good ones.</em>' }[app.view] || $('#page-title').innerHTML);
  $('#page-subtitle').textContent = ({ home: 'A little less noise. A lot more of what matters to you.', latest: 'The latest stories from the sources you follow.', trending: 'What’s gathering attention across your topics.', saved: 'Your reading list, ready when you are.' }[app.view] || $('#page-subtitle').textContent);
}
function renderAuthRequired(title, description) {
  $('#feed-status').innerHTML = '<span class="status-live"><i></i> YOUR LIBRARY</span>';
  $('#story-feed').innerHTML = emptyState('⌑', title, description, '<button class="primary-button" data-auth="register">Join HOOK</button>');
  $('#feed-end').classList.remove('visible');
}
function renderFollowing() {
  const people = app.state.people || [];
  const title = $('#story-feed');
  $('#feed-status').innerHTML = '<span class="status-live"><i></i> YOUR TECH COMMUNITY</span>';
  if (!app.state.user) return renderAuthRequired('Find your people', 'Create a profile to follow people and build a feed around your corner of tech.');
  title.innerHTML = people.length ? `<div class="right-card" style="padding:5px 15px">${people.map(personRow).join('')}</div>` : emptyState('↗', 'Your network starts here', 'Invite a classmate or teammate to make a HOOK profile on this device. Profiles are stored locally.');
  $('#feed-end').classList.remove('visible');
}
function renderActivity() {
  if (!app.state.user) return renderAuthRequired('Your signal, in motion', 'Create a local profile to see your reading and feedback history.');
  const user = app.state.user;
  const feed = app.state.feed || [];
  const saved = feed.filter(a => a.saved).length;
  const liked = feed.filter(a => a.liked).length;
  const chosen = (user.interests || []).map(topicInfo);
  $('#feed-status').innerHTML = '<span class="status-live"><i></i> YOUR DATA STAYS ON THIS DEVICE</span>';
  $('#story-feed').innerHTML = `<div class="right-card" style="padding:20px"><div class="eyebrow">A PERSONAL SNAPSHOT</div><h2 style="font-size:24px;letter-spacing:-.04em;margin:12px 0 5px">Your signal has a shape.</h2><p style="color:var(--muted);font-size:10px;line-height:1.6">These are counts from this local HOOK profile and current feed. No external activity metrics are invented.</p><div class="topic-picker-list"><div class="profile-view"><strong>${(user.interests || []).length}</strong><p class="modal-sub" style="margin:5px 0 0">topics followed</p></div><div class="profile-view"><strong>${saved}</strong><p class="modal-sub" style="margin:5px 0 0">stories saved in this feed</p></div><div class="profile-view"><strong>${liked}</strong><p class="modal-sub" style="margin:5px 0 0">stories liked in this feed</p></div></div><div class="interest-grid">${chosen.map(t => `<span class="interest-chip selected">${esc(t.label)}</span>`).join('') || '<span class="pulse-empty">Choose topics in “Tune your signal.”</span>'}</div><button class="primary-button" style="margin-top:16px" data-open="topics">Tune my interests</button></div>`;
  $('#feed-end').classList.remove('visible');
}
async function runSearch(query, showModal = true) {
  app.search = String(query || '').trim();
  if (!app.search) return;
  try {
    const result = await api(`/api/search?q=${encodeURIComponent(app.search)}`);
    if (showModal) {
      const results = (result.results || []).map(story => `<a class="search-result" href="${story.status === 'demo' ? '#' : esc(story.url)}" ${story.status === 'demo' ? 'data-demo-link="1"' : 'target="_blank" rel="noopener noreferrer"'}><div>${icon('external')}</div><div><strong>${esc(story.title)}</strong><small>${esc(story.source)} · ${(story.topics || []).map(t => esc(topicInfo(t).short)).join(' · ')}</small></div></a>`).join('');
      const members = (result.members || []).map(p => personRow({ ...p, following: false })).join('');
      modal(`<div class="modal modal-wide"><div class="modal-top"><h2>Search “${esc(app.search)}”</h2><button class="close-modal" data-close aria-label="Close">×</button></div><p class="modal-sub">Stories, topics, and local members.</p><div class="search-results">${results || '<p class="pulse-empty">No stories found for that search.</p>'}</div>${members ? `<div class="rail-divider"></div><div class="right-card-heading" style="margin:10px 0">MEMBERS</div>${members}` : ''}</div>`);
    } else {
      $('#feed-status').innerHTML = `<span class="status-live"><i></i> SEARCH RESULTS · “${esc(app.search)}”</span>`;
      const stories = result.results || [];
      const members = result.members || [];
      $('#story-feed').innerHTML = stories.length ? stories.map(storyCard).join('') : emptyState('⌕', 'No matches yet', 'Try a topic like security, AI, software, or cloud.') + (members.length ? `<div class="right-card" style="padding:6px 15px">${members.map(personRow).join('')}</div>` : '');
      $('#feed-end').classList.remove('visible');
    }
  } catch (e) { toast(e.message); }
}
function openAuth(mode = 'register') {
  app.authMode = mode;
  const isRegister = mode === 'register';
  const interestButtons = app.state.topics.map(t => `<button type="button" class="interest-chip ${app.selectedInterests.has(t.slug) ? 'selected' : ''}" data-interest="${esc(t.slug)}">${esc(t.short)}</button>`).join('');
  modal(`<div class="modal"><div class="modal-top"><h2>${isRegister ? 'Find your signal.' : 'Welcome back.'}</h2><button class="close-modal" data-close aria-label="Close">×</button></div><p class="modal-sub">${isRegister ? 'Create your on-device HOOK profile. Your password is stored as a salted hash; this local demo does not send verification email.' : 'Sign in to your local HOOK profile.'}</p><div class="auth-switch"><button class="${isRegister ? 'selected' : ''}" data-auth-mode="register">Join HOOK</button><button class="${!isRegister ? 'selected' : ''}" data-auth-mode="login">Sign in</button></div><form class="form-stack" id="auth-form"><div class="modal-error" id="auth-error"></div>${isRegister ? `<label class="field"><span>Your name</span><input name="displayName" required maxlength="50" autocomplete="name" placeholder="Ada Lovelace"></label><label class="field"><span>Handle</span><input name="handle" required minlength="3" maxlength="24" autocomplete="username" placeholder="ada_codes"></label>` : ''}<label class="field"><span>Email</span><input name="email" type="email" required maxlength="150" autocomplete="email" placeholder="you@example.com"></label><label class="field"><span>Password</span><input name="password" type="password" required minlength="${isRegister ? 10 : 1}" autocomplete="${isRegister ? 'new-password' : 'current-password'}" placeholder="${isRegister ? 'At least 10 characters' : 'Your password'}"></label>${isRegister ? `<div><div class="field"><span>What do you follow?</span></div><div class="interest-grid">${interestButtons}</div></div>` : ''}<button class="primary-button" type="submit">${isRegister ? 'Create my profile' : 'Sign in'}</button></form><p class="modal-sub" style="margin:13px 0 0;font-size:8px">Local-first demo · no ad tracking · no paid service keys</p></div>`);
}
function openAccount() {
  if (!app.state.user) return openAuth('register');
  const user = app.state.user;
  modal(`<div class="modal"><div class="modal-top"><h2>Your HOOK profile</h2><button class="close-modal" data-close aria-label="Close">×</button></div><div class="profile-view"><div class="profile-top"><div class="person-avatar profile-large" style="background:${esc(user.avatar || '#8172df')}">${esc(initials(user.displayName))}</div><div><h3>${esc(user.displayName)}</h3><span>@${esc(user.handle)}</span></div></div><p class="profile-bio">${esc(user.bio || 'A curious mind in tech.')}</p><div class="profile-stats"><span><strong>${(user.interests || []).length}</strong> topics</span><span><strong>${(app.state.people || []).filter(p => p.following).length}</strong> following</span><span>Local profile</span></div></div><form id="profile-form" class="form-stack" style="margin-top:16px"><label class="field"><span>Display name</span><input name="displayName" value="${esc(user.displayName)}" maxlength="50"></label><label class="field"><span>Short bio</span><textarea name="bio" maxlength="160" placeholder="What are you working on?">${esc(user.bio || '')}</textarea></label><button class="secondary-button" type="button" data-open="topics">Edit followed topics</button><button class="primary-button" type="submit">Save profile</button><button class="secondary-button" type="button" data-logout>Sign out</button></form></div>`);
}
function openTopics() {
  const chosen = new Set(app.state.user?.interests || app.selectedInterests);
  modal(`<div class="modal modal-wide"><div class="modal-top"><h2>Fine-tune your signal.</h2><button class="close-modal" data-close aria-label="Close">×</button></div><p class="modal-sub">Pick the subjects you care about. HOOK uses these choices with freshness, source provenance, and your feedback to rank the feed.</p><div class="topic-picker-list">${app.state.topics.map(t => `<button type="button" class="interest-chip ${chosen.has(t.slug) ? 'selected' : ''}" data-interest="${esc(t.slug)}">${esc(t.label)}</button>`).join('')}</div><button class="primary-button" id="save-topics">Save my topics</button><p class="modal-sub" style="font-size:8px;margin:12px 0 0">The ranking score is a heuristic, not a fact-check or a guarantee of coverage.</p></div>`);
  app.selectedInterests = chosen;
}
async function openSources() {
  try { const status = await api('/api/bootstrap'); app.state.sources = status.sources; }
  catch { /* use the current source snapshot */ }
  const sourcesHtml = (app.state.sources || []).map(s => `<div class="source-row"><i class="source-status ${s.status?.ok ? 'ok' : s.status?.ok === false ? 'bad' : ''}"></i><div><strong>${esc(s.name)}</strong><span>${s.tier === 'primary' ? 'Publisher feed' : 'Independent newsroom'}</span></div><em>${s.status?.ok ? `${s.status.count} items` : s.status?.error ? 'Check failed' : 'Not checked'}</em></div>`).join('');
  modal(`<div class="modal"><div class="modal-top"><h2>Where the signal comes from.</h2><button class="close-modal" data-close aria-label="Close">×</button></div><p class="modal-sub">HOOK reads public RSS feeds, preserves the publisher link, and labels source provenance. A publisher feed isn’t the same as independent verification.</p><div class="source-list">${sourcesHtml}</div><button class="primary-button" style="margin-top:15px" data-sync>Catch up now</button><p class="modal-sub" style="font-size:8px;margin:11px 0 0">Feeds unavailable here? The clearly marked sample stories remain on screen.</p></div>`);
}
function openNotifications() {
  const notes = app.state.notifications || [];
  modal(`<div class="modal"><div class="modal-top"><h2>Little signals.</h2><button class="close-modal" data-close aria-label="Close">×</button></div><p class="modal-sub">Notifications from your local HOOK community.</p><div class="notification-list">${notes.length ? notes.map(n => `<div class="notification-item"><i class="notif-dot" style="${n.read ? 'background:var(--line)' : ''}"></i><span>${esc(n.text)}<br><small>${esc(displayDate(n.createdAt))}</small></span></div>`).join('') : '<div class="pulse-empty">Nothing new. Enjoy the quiet.</div>'}</div></div>`);
  if (app.state.user) api('/api/notifications/read', { method: 'POST', body: '{}' }).then(refreshBootstrap).catch(() => {});
}
async function toggleAction(action, articleId) {
  if (!app.state.user) { openAuth('register'); toast('Join HOOK to save your feedback on this device.'); return; }
  try {
    await api(`/api/articles/${encodeURIComponent(articleId)}/reaction`, { method: 'POST', body: JSON.stringify({ action }) });
    await refreshBootstrap();
    if (action === 'more') toast('Got it — showing more like this.');
    if (action === 'less') toast('Got it — we’ll turn down similar stories.');
  } catch (e) { toast(e.message); }
}
async function loadComments(articleId) {
  app.commentsOpen.add(articleId);
  $(`#comments-${CSS.escape(articleId)}`)?.classList.add('open');
  try {
    const result = await api(`/api/articles/${encodeURIComponent(articleId)}/comments`);
    const list = $(`#comment-list-${CSS.escape(articleId)}`);
    if (!list) return;
    list.innerHTML = result.comments.length ? result.comments.map(c => `<div class="comment"><strong>${esc(c.member?.displayName || 'Member')} <span style="color:var(--faint);font-weight:400">@${esc(c.member?.handle || 'member')}</span></strong>${esc(c.text)}</div>`).join('') : '<span class="pulse-empty">No comments yet. Add a thoughtful first take.</span>';
  } catch (e) { toast(e.message); }
}
async function follow(handle) {
  if (!app.state.user) { openAuth('register'); toast('Create a profile to follow members.'); return; }
  try { await api(`/api/people/${encodeURIComponent(handle)}/follow`, { method: 'POST', body: '{}' }); await refreshBootstrap(); toast('Following updated.'); }
  catch (e) { toast(e.message); }
}
async function syncFeeds() {
  if (app.busy) return;
  app.busy = true;
  const button = $('#sync-button'); button.classList.add('spinning'); button.disabled = true;
  toast('Checking publisher feeds…');
  try {
    const result = await api('/api/sync', { method: 'POST', body: '{}' });
    await refreshBootstrap();
    toast(result.fresh ? `Caught ${result.fresh} new ${result.fresh === 1 ? 'story' : 'stories'}.` : result.demo ? 'Feeds didn’t answer; sample cards are still available.' : 'You’re all caught up.');
    if ($('#modal-root').querySelector('.source-list')) openSources();
  } catch (e) { toast(e.message); }
  finally { app.busy = false; button.classList.remove('spinning'); button.disabled = false; }
}
async function switchView(view) {
  app.view = view; app.topic = view === 'home' ? app.topic : '';
  if (view === 'home') app.mode = 'for-you';
  if (view === 'latest' || view === 'trending') app.mode = view;
  renderShell(); await refreshView();
}
function handleActionClick(event) {
  const button = event.target.closest('button,a');
  if (!button) return;
  if (button.matches('[data-close]')) { closeModal(); return; }
  if (button.dataset.auth) { openAuth(button.dataset.auth); return; }
  if (button.dataset.authMode) { openAuth(button.dataset.authMode); return; }
  if (button.dataset.interest) {
    const slug = button.dataset.interest;
    if (app.selectedInterests.has(slug)) app.selectedInterests.delete(slug); else app.selectedInterests.add(slug);
    button.classList.toggle('selected', app.selectedInterests.has(slug)); return;
  }
  if (button.dataset.view) { void switchView(button.dataset.view); return; }
  if (button.dataset.mode) { app.mode = button.dataset.mode; app.view = app.mode === 'for-you' ? 'home' : app.mode; renderShell(); void refreshView(); return; }
  if (button.dataset.topic) { app.topic = app.topic === button.dataset.topic ? '' : button.dataset.topic; app.view = 'home'; app.mode = 'for-you'; renderShell(); void refreshView(); return; }
  if (button.dataset.open === 'topics') { openTopics(); return; }
  if (button.dataset.open === 'sources') { void openSources(); return; }
  if (button.dataset.open) { void switchView(button.dataset.open); return; }
  if (button.id === 'account-button' || button.id === 'mobile-account' || button.id === 'profile-menu' || button.id === 'rail-profile') { openAccount(); return; }
  if (button.id === 'edit-topics' || button.id === 'tune-feed' || button.id === 'filter-button') { openTopics(); return; }
  if (button.id === 'notice-button') { openNotifications(); return; }
  if (button.id === 'sync-button' || button.hasAttribute('data-sync')) { void syncFeeds(); return; }
  if (button.id === 'theme-toggle') { document.body.classList.toggle('dark'); localStorage.setItem('hook-theme', document.body.classList.contains('dark') ? 'dark' : 'light'); return; }
  if (button.id === 'save-topics') {
    const interests = [...app.selectedInterests];
    if (app.state.user) api('/api/profile', { method: 'PUT', body: JSON.stringify({ interests }) }).then(refreshBootstrap).then(closeModal).then(() => toast('Your signal is tuned.')).catch(e => toast(e.message));
    else { app.selectedInterests = new Set(interests); closeModal(); openAuth('register'); }
    return;
  }
  if (button.dataset.action) { void toggleAction(button.dataset.action, button.dataset.id); return; }
  if (button.dataset.feedback) { void toggleAction(button.dataset.feedback, button.dataset.id); app.openMenu = ''; return; }
  if (button.dataset.why) { $(`#why-${CSS.escape(button.dataset.why)}`)?.classList.toggle('open'); return; }
  if (button.dataset.comments) {
    const articleId = button.dataset.comments;
    if (app.commentsOpen.has(articleId)) { app.commentsOpen.delete(articleId); $(`#comments-${CSS.escape(articleId)}`)?.classList.remove('open'); }
    else void loadComments(articleId);
    return;
  }
  if (button.dataset.menu) { app.openMenu = app.openMenu === button.dataset.menu ? '' : button.dataset.menu; void refreshView(); return; }
  if (button.dataset.follow) { void follow(button.dataset.follow); return; }
  if (button.dataset.report) { api('/api/reports', { method: 'POST', body: JSON.stringify({ articleId: button.dataset.report }) }).then(() => toast('Thanks — your report is saved for review.')).catch(e => toast(e.message)); app.openMenu = ''; return; }
  if (button.dataset.share) {
    const story = app.state.feed.find(a => a.id === button.dataset.share);
    if (!story) return;
    api('/api/share', { method: 'POST', body: JSON.stringify({ articleId: story.id }) }).catch(() => {});
    if (navigator.clipboard && story.status !== 'demo') navigator.clipboard.writeText(story.url).then(() => toast('Story link copied.')).catch(() => toast('Share this story from the publisher link.'));
    else toast(story.status === 'demo' ? 'This is sample content, so it has no publisher link.' : 'Share this story from its publisher link.');
    return;
  }
  if (button.hasAttribute('data-demo-link')) { event.preventDefault(); toast('Sample story only. Catch up on publisher feeds for live reporting.'); }
}
document.addEventListener('click', handleActionClick);
document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.id === 'auth-form') {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const mode = app.authMode;
    const body = mode === 'register' ? { ...values, interests: [...app.selectedInterests] } : values;
    try { await api(`/api/auth/${mode}`, { method: 'POST', body: JSON.stringify(body) }); closeModal(); await refreshBootstrap(); toast(mode === 'register' ? 'Welcome to HOOK.' : 'You’re signed in.'); }
    catch (e) { const error = $('#auth-error'); if (error) { error.textContent = e.message; error.classList.add('show'); } }
  }
  if (form.id === 'profile-form') {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    try { await api('/api/profile', { method: 'PUT', body: JSON.stringify(values) }); closeModal(); await refreshBootstrap(); toast('Profile saved.'); }
    catch (e) { toast(e.message); }
  }
  const articleId = form.dataset.commentForm;
  if (articleId) {
    event.preventDefault(); const input = form.elements.text; const text = input.value.trim(); if (!text) return;
    try { await api(`/api/articles/${encodeURIComponent(articleId)}/comments`, { method: 'POST', body: JSON.stringify({ text }) }); input.value = ''; await loadComments(articleId); await refreshBootstrap(); }
    catch (e) { toast(e.message); if (e.message.includes('Sign in')) openAuth('register'); }
  }
});
document.addEventListener('click', async event => {
  const button = event.target.closest('[data-logout]');
  if (button) { try { await api('/api/auth/logout', { method: 'POST', body: '{}' }); closeModal(); await refreshBootstrap(); toast('Signed out on this device.'); } catch (e) { toast(e.message); } }
});
$('#global-search').addEventListener('keydown', event => { if (event.key === 'Enter') { app.view = 'search'; app.topic = ''; app.search = event.currentTarget.value.trim(); renderShell(); closeModal(); void refreshView(); event.currentTarget.blur(); } });
$('#global-search').addEventListener('input', event => { clearTimeout(app.searchTimer); const value = event.target.value.trim(); if (value.length >= 2) app.searchTimer = setTimeout(() => void runSearch(value), 500); });
document.addEventListener('keydown', event => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); $('#global-search').focus(); } if (event.key === 'Escape') closeModal(); });
$('#refresh-people').addEventListener('click', () => { void refreshBootstrap(); toast('Suggestions refreshed.'); });
if (localStorage.getItem('hook-theme') === 'dark') document.body.classList.add('dark');
refreshBootstrap().catch(error => {
  $('#story-feed').innerHTML = emptyState('!', 'HOOK couldn’t reach its local service', 'Make sure the HOOK server is running, then refresh this page.');
  $('#feed-status').innerHTML = `<span>${esc(error.message)}</span>`;
});

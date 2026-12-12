const SB_URL = "https://" + "eyjpvniceumpbxubbefm.supabase.co";
const SB_KEY = "sb_publishable_qie0MrJ4pHxesoV4UpDZsg_tHxHBGAO";
const HEADERS = { "apikey": SB_KEY, "Authorization": "Bearer " + SB_KEY, "Content-Type": "application/json" };
const $ = id => document.getElementById(id);
const el = (t, c, txt, fn) => { const e = document.createElement(t); if (c) e.className = c; if (txt) e.textContent = txt; if (fn) e.onclick = fn; return e; };

const sessionId = sessionStorage.getItem("mc_sid") || ("v_" + Math.random().toString(36).slice(2, 10));
sessionStorage.setItem("mc_sid", sessionId);

let user = JSON.parse(localStorage.getItem("mc_user")), users = {}, streams = Array(), chats = {}, verifyRequests = {};
let activeId = null, media = null, mode = "login", cover = "", tempAvatar = "", peer = null, currentCat = "all";

function avatarEl(u, cls = "") {
    const d = el("div", ("avatar " + cls).trim()), av = users[u]?.avatar || (user?.username === u ? user.avatar : "");
    if (av) d.style.backgroundImage = "url('" + av + "')"; else d.textContent = u ? u.charAt(0).toUpperCase() : "?";
    return d;
}

const getTotalFans = u => (users[u]?.fans?.length || 0) + (Number(users[u]?.bonusFans) || 0);
function getStarType(u) {
    const d = users[u] || (user?.username === u ? user : null); if (!d) return null;
    if (u === "Mizecraftoff" || d.star === "red") return "red";
    if (d.star === "blue") return "blue";
    if (d.star === "yellow" || getTotalFans(u) >= 200000) return "yellow";
    return null;
}

function userNode(u, pref = "", suf = "") {
    const s = el("span", "", pref + u), st = getStarType(u);
    if (st) {
        const cols = { yellow: "#ffd600", blue: "#00b0ff", red: "#ff1744" };
        const svg = document.createElementNS("http://" + "www." + "w3." + "org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("class", "verified-icon");
        svg.innerHTML = '<polygon points="50,3 64,35 98,38 72,61 80,95 50,77 20,95 28,61 2,38 36,35" fill="' + cols[st] + '" stroke="#000" stroke-width="4"/>';
        s.append(svg);
    }
    if (suf) s.append(document.createTextNode(suf));
    return s;
}

// Подсчёт реальных активных зрителей за последние 10 секунд
function getRealViewers(s) {
    if (!s) return 0;
    const now = Date.now(), list = s.activeViewers || {};
    const count = Object.values(list).filter(ts => now - ts < 10000).length;
    return Math.max(1, count);
}

async function cloudSet(path, val) {
    const r = await fetch(SB_URL + "/rest/v1/kv?id=eq.db", { headers: HEADERS });
    const data = (await r.json()).at(0)?.val || {};
    const keys = path.split("/"); let cur = data;
    for (let i = 0; i < keys.length - 1; i++) { if (!cur[keys.at(i)]) cur[keys.at(i)] = {}; cur = cur[keys.at(i)]; }
    val === null ? delete cur[keys.at(-1)] : (cur[keys.at(-1)] = val);
    await fetch(SB_URL + "/rest/v1/kv?id=eq.db", { method: "PATCH", headers: HEADERS, body: JSON.stringify({ val: data }) });
    await syncCloud();
}

async function syncCloud() {
    try {
        const r = await fetch(SB_URL + "/rest/v1/kv?id=eq.db", { headers: HEADERS });
        const data = (await r.json()).at(0)?.val || {};
        if (data.users) users = data.users;
        streams = data.streams ? Object.values(data.streams) : Array();
        chats = data.chats || {}; verifyRequests = data.verifyRequests || {};
        if (user && Object.keys(users).length && !users[user.username]) return logout();
        if (user && users[user.username]?.banned) { alert("Аккаунт забанен!"); return logout(); }

        // Отправляем пульс зрителя, если сейчас смотрим активный стрим
        if (activeId) {
            const curStream = streams.find(x => x.id === activeId);
            if (curStream) {
                const now = Date.now();
                const av = curStream.activeViewers || {};
                Object.keys(av).forEach(k => { if (now - av[k] >= 10000) delete av[k]; });
                av[sessionId] = now;
                curStream.activeViewers = av;
                fetch(SB_URL + "/rest/v1/kv?id=eq.db", { method: "PATCH", headers: HEADERS, body: JSON.stringify({ val: { ...data, streams: { ...data.streams, [curStream.streamer]: curStream } } }) });
            }
        }

        if (!document.querySelector(".profile-dropdown.show")) updateAuth();
        renderStreams();
        if (activeId) { loadChat(activeId, "chatMessages"); const s = streams.find(x => x.id === activeId); if (s) updateInfo(s); }
        if ($("dashboardView")?.style.display === "block") refreshDash();
        if ($("adminView")?.style.display === "block") renderAdmin();
        if ($("verifyFormView")?.style.display === "block") refreshVerifyView();
    } catch {}
}

window.onload = () => {
    const sc = document.createElement("script"); sc.src = "https://" + "cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js";
    sc.onload = initPeer; document.head.append(sc);
    setTheme(localStorage.getItem("mc_theme") || "dark"); updateAuth(); syncCloud(); setInterval(syncCloud, 2500);
};
window.onclick = e => { if (!e.target.closest(".profile-menu-wrap")) document.querySelectorAll(".profile-dropdown").forEach(d => d.classList.remove("show")); };
function initPeer() { if (user && typeof Peer !== "undefined" && !peer) { peer = new Peer("mizecraft_" + user.username); peer.on("open", id => $("peerIdInfo") && ($("peerIdInfo").textContent = "ID: " + id)); peer.on("call", c => media && c.answer(media)); } }
const toggleTheme = () => setTheme(document.body.classList.contains("dark-theme") ? "light" : "dark");
function setTheme(t) { document.body.className = t + "-theme"; localStorage.setItem("mc_theme", t); const b = $("themeBtn"); if (!b) return; b.textContent = t === "dark" ? "☀" : "☾"; b.style.fontSize = "1.1rem"; b.style.color = "var(--text-main)"; }

function switchView(v) {
    document.querySelectorAll(".profile-dropdown").forEach(d => d.classList.remove("show"));
    if (v !== "mainView" && !user) return openModal("login");
    ["mainView", "settingsView", "verifyFormView", "dashboardView", "adminView"].forEach(id => $(id) && ($(id).style.display = id === v ? "block" : "none"));
    $("navMain")?.classList.toggle("active", v === "mainView");
    if (v === "settingsView") refreshSettings();
    if (v === "verifyFormView") refreshVerifyView();
    if (v === "dashboardView") refreshDash();
    if (v === "adminView") renderAdmin();
}

const openModal = m => { mode = m; $("modalTitle").textContent = m === "register" ? "Регистрация" : "Вход"; $("authModal").style.display = "flex"; };
const closeModal = () => $("authModal").style.display = "none";

async function handleAuth(e) {
    e.preventDefault(); await syncCloud();
    const u = $("usernameInput").value.trim(), p = $("passwordInput").value.trim();
    if (mode === "register") {
        if (users[u]) return alert("Имя занято!");
        const own = u === "Mizecraftoff";
        await cloudSet("users/" + u, { username: u, password: p, avatar: "", fans: Array(), bonusFans: 0, star: own ? "red" : null, isAdmin: own, banned: false, muted: false });
    } else if (!users[u] || users[u].password !== p) return alert("Неверные данные!");
    else if (users[u].banned) return alert("Аккаунт забанен!");
    user = users[u]; localStorage.setItem("mc_user", JSON.stringify(user)); updateAuth(); closeModal(); initPeer();
}

function logout() { user = null; localStorage.removeItem("mc_user"); updateAuth(); switchView("mainView"); }

function updateAuth() {
    const u = user ? (users[user.username] || user) : null, box = $("authSection"); if (!box) return; box.innerHTML = "";
    if (!u) return box.append(el("button", "btn btn-secondary", "Войти", () => openModal("login")), el("button", "btn btn-primary", "Регистрация", () => openModal("register")));
    const wrap = el("div", "profile-menu-wrap"), drop = el("div", "profile-dropdown"), trig = el("button", "profile-trigger", "", () => drop.classList.toggle("show"));
    trig.append(avatarEl(u.username, "avatar-sm"), userNode(u.username));
    drop.append(el("button", "dropdown-item", "Панель управления", () => switchView("dashboardView")), el("button", "dropdown-item", "Настройки аккаунта", () => switchView("settingsView")), el("button", "dropdown-item", "Заявка на синюю ★", () => switchView("verifyFormView")));
    if (u.isAdmin || u.username === "Mizecraftoff") { const a = el("button", "dropdown-item", "Админ-панель", () => switchView("adminView")); a.style.color = "var(--warn)"; drop.append(a); }
    drop.append(el("div", "dropdown-divider"), el("button", "dropdown-item", "Выйти", logout));
    wrap.append(trig, drop); box.append(wrap);
}

function refreshSettings() { if (!user) return; const u = users[user.username] || user; tempAvatar = u.avatar || ""; $("settingsUsername").innerHTML = ""; $("settingsUsername").append(userNode(u.username)); $("settingsFansCount").textContent = getTotalFans(u.username); const p = $("settingsAvatarPreview"); p.style.backgroundImage = tempAvatar ? "url('" + tempAvatar + "')" : ""; p.textContent = tempAvatar ? "" : u.username.charAt(0).toUpperCase(); }
function handleAvatarUpload(e) { const f = e.target.files.item(0); if (!f) return; const r = new FileReader(); r.onload = ev => { const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); c.width = 150; c.height = 150; c.getContext("2d").drawImage(img, 0, 0, 150, 150); tempAvatar = c.toDataURL("image/jpeg", 0.85); $("settingsAvatarPreview").style.backgroundImage = "url('" + tempAvatar + "')"; $("settingsAvatarPreview").textContent = ""; }; img.src = ev.target.result; }; r.readAsDataURL(f); }
async function saveAccountSettings() { if (!user) return; const u = users[user.username] || user, np = $("newPasswordInput").value.trim(); if (tempAvatar) u.avatar = tempAvatar; if (np) u.password = np; await cloudSet("users/" + user.username, u); $("newPasswordInput").value = ""; updateAuth(); alert("Сохранено!"); }
async function deleteMyAccount() { if (user && confirm("Удалить аккаунт?")) { const t = user.username; await stopCurrentStream(); await cloudSet("users/" + t, null); logout(); } }

function toggleCustomRole() { const c = $("verRoleSelect").value === "custom"; $("verCustomRoleWrap").style.display = c ? "block" : "none"; $("verCustomRoleInput").required = c; }
function refreshVerifyView() {
    if (!user) return; $("verNickInput").value = user.username; const req = verifyRequests[user.username], st = $("verStatusText");
    if (users[user.username]?.star === "blue" || users[user.username]?.star === "red") { st.style.color = "var(--accent)"; st.textContent = "У вас уже есть верификация!"; }
    else if (req?.status === "revision") { st.style.color = "var(--warn)"; st.textContent = "Доработай свою заявку! Комментарий: " + (req.note || "исправь данные."); }
    else if (req?.status === "rejected") { st.style.color = "var(--danger)"; st.textContent = "Заявка отклонена. Подайте новую."; }
    else if (req?.status === "pending") { st.style.color = "var(--accent)"; st.textContent = "Ваша заявка на рассмотрении..."; }
    else st.textContent = "";
}
async function submitVerifyRequest(e) {
    e.preventDefault(); if (!user) return openModal("login");
    const roleVal = $("verRoleSelect").value === "custom" ? ($("verCustomRoleInput").value.trim() || "Другое") : $("verRoleSelect").value;
    let lk = $("verLinkInput").value.trim(); if (lk && !lk.startsWith("http://") && !lk.startsWith("https://")) lk = "https://" + lk;
    await cloudSet("verifyRequests/" + user.username, { username: user.username, role: roleVal, link: lk, reason: $("verReasonInput").value.trim(), status: "pending", note: "", date: new Date().toLocaleDateString("ru-RU") });
    $("verLinkInput").value = ""; $("verReasonInput").value = ""; $("verCustomRoleInput").value = ""; alert("Заявка отправлена!"); refreshVerifyView();
}

async function toggleFan() { if (!user) return openModal("login"); const s = streams.find(x => x.id === activeId); if (!s || s.streamer === user.username) return; const f = users[s.streamer]?.fans || Array(), i = f.indexOf(user.username); i === -1 ? f.push(user.username) : f.splice(i, 1); await cloudSet("users/" + s.streamer + "/fans", f); }
function handleCoverUpload(e) { const f = e.target.files.item(0); if (!f) return; const r = new FileReader(); r.onload = ev => cover = ev.target.result; r.readAsDataURL(f); }
async function startStreamFromDash() {
    if (!user) return openModal("login");
    try {
        media = $("dashSourceSelect").value === "screen" ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }) : await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        await cloudSet("chats/s_" + user.username, null);
        const s = { id: "s_" + user.username, streamer: user.username, title: $("dashTitleInput").value.trim() || "Стрим на Mizecraft", category: $("dashCategorySelect").value || "Minecraft", cover, activeViewers: { [sessionId]: Date.now() }, banned: Array(), muted: Array() };
        await cloudSet("streams/" + user.username, s); $("startStreamBtn").style.display = "none"; $("stopStreamBtn").style.display = "inline-block";
        const t = media.getVideoTracks().at(0); if (t) t.onended = stopCurrentStream;
        switchView("mainView"); playStream(s);
    } catch (err) { alert("Ошибка: " + err.message); }
}
async function updateStreamMeta() { const s = streams.find(x => x.streamer === user.username); if (!s) return alert("Запустите стрим!"); if ($("dashTitleInput").value.trim()) s.title = $("dashTitleInput").value.trim(); s.category = $("dashCategorySelect").value; if (cover) s.cover = cover; await cloudSet("streams/" + user.username, s); alert("Сохранено!"); }
async function stopCurrentStream() { media?.getTracks().forEach(t => t.stop()); media = null; if (user) { await cloudSet("streams/" + user.username, null); await cloudSet("chats/s_" + user.username, null); } $("startStreamBtn").style.display = "inline-block"; $("stopStreamBtn").style.display = "none"; resetPlayer(); }
function resetPlayer() { activeId = null; $("liveVideoPlayer").style.display = "none"; $("videoPlaceholder").style.display = "block"; $("liveBadge").textContent = "НЕ В ЭФИРЕ"; $("liveBadge").style.background = "#53535f"; $("placeholderTitle").textContent = "Выберите стрим"; $("streamCoverPreview").src = "logo.png"; $("infoTitle").textContent = "Трансляция не выбрана"; $("infoStreamer").textContent = "@mizecraft"; $("infoCategory").style.display = "none"; $("infoViewers").textContent = "0"; $("infoFans").textContent = "0"; if ($("chatMessages")) $("chatMessages").innerHTML = ""; }

async function togglePunish(t, type) { const s = streams.find(x => x.streamer === user.username); if (!s) return alert("Запустите стрим!"); s[type] = s[type] || Array(); const i = s[type].indexOf(t); i === -1 ? s[type].push(t) : s[type].splice(i, 1); await cloudSet("streams/" + user.username, s); }
function refreshDash() {
    if (!user) return; const fans = users[user.username]?.fans || Array(), s = streams.find(x => x.streamer === user.username);
    $("dashFansCount").textContent = getTotalFans(user.username); $("dashViewers").textContent = s ? getRealViewers(s) : 0;
    const fl = $("dashFansList"); fl.innerHTML = ""; fans.length ? fans.forEach(f => { const li = el("li"); li.append(userNode(f)); fl.append(li); }) : fl.append(el("li", "", "Нет фанов"));
    loadChat("s_" + user.username, "dashChatBox"); const ml = $("streamModList"); ml.innerHTML = "";
    Object.keys(users).filter(u => u !== user.username).forEach(u => { const m = s?.muted?.includes(u), b = s?.banned?.includes(u), li = el("li"), a = el("div", "manage-actions"); a.append(el("button", "btn btn-sm " + (m ? "btn-warn" : "btn-secondary"), m ? "Размут" : "Мут", () => togglePunish(u, "muted")), el("button", "btn btn-sm " + (b ? "btn-danger" : "btn-secondary"), b ? "Разбан" : "Бан", () => togglePunish(u, "banned"))); li.append(userNode(u), a); ml.append(li); });
}

async function boostFansPrompt(u) { const v = prompt("Фаны для " + u + ":", users[u]?.bonusFans || "200000"); if (v !== null && !isNaN(parseInt(v))) await cloudSet("users/" + u + "/bonusFans", Math.max(0, parseInt(v))); }
function renderAdmin() {
    const vl = $("adminVerifyList"); if (vl) { vl.innerHTML = ""; const p = Object.values(verifyRequests).filter(r => r.status === "pending"); if (!p.length) vl.append(el("li", "", "Нет заявок")); p.forEach(r => { const li = el("li"), inf = el("div"), a = el("div", "manage-actions"); inf.style.cssText = "display:flex;flex-direction:column;gap:3px"; const lk = el("a", "", r.link); lk.href = r.link; lk.target = "_blank"; lk.style.color = "var(--accent)"; inf.append(el("b", "", r.username + " [" + (r.role || "Стример") + "]"), lk, el("small", "", r.reason)); a.append(el("button", "btn btn-sm btn-primary", "Одобрить ★", async () => { await cloudSet("users/" + r.username + "/star", "blue"); await cloudSet("verifyRequests/" + r.username + "/status", "approved"); }), el("button", "btn btn-sm btn-warn", "Доработать", async () => { const msg = prompt("Что нужно доработать?", "Укажи корректную ссылку"); if (msg !== null) { await cloudSet("verifyRequests/" + r.username + "/note", msg); await cloudSet("verifyRequests/" + r.username + "/status", "revision"); } }), el("button", "btn btn-sm btn-danger", "Отклонить", async () => { await cloudSet("verifyRequests/" + r.username + "/status", "rejected"); })); li.append(inf, a); vl.append(li); }); }
    const l = $("adminUsersList"); l.innerHTML = ""; const own = user?.username === "Mizecraftoff";
    Object.values(users).forEach(u => { const li = el("li"), inf = el("div"), a = el("div", "manage-actions"), b = el("b"); inf.style.cssText = "display:flex;align-items:center;gap:8px"; b.append(userNode(u.username)); inf.append(avatarEl(u.username, "avatar-sm"), b, el("small", "", " (" + getTotalFans(u.username) + ")")); if (own) a.append(el("button", "btn btn-sm btn-primary", "+ Фаны", () => boostFansPrompt(u.username))); a.append(el("button", "btn btn-sm " + (u.star === "yellow" ? "btn-warn" : "btn-secondary"), "Жёлтая ★", () => cloudSet("users/" + u.username + "/star", "yellow")), el("button", "btn btn-sm " + (u.star === "blue" ? "btn-primary" : "btn-secondary"), "Синяя ★", () => cloudSet("users/" + u.username + "/star", "blue"))); if (own) a.append(el("button", "btn btn-sm " + (u.star === "red" ? "btn-danger" : "btn-secondary"), "Красная ★", () => cloudSet("users/" + u.username + "/star", "red"))); a.append(el("button", "btn btn-sm btn-secondary", "Убрать ★", () => cloudSet("users/" + u.username + "/star", null))); if (u.username !== "Mizecraftoff") { a.append(el("button", "btn btn-sm btn-secondary", u.muted ? "Размут" : "Мут", () => cloudSet("users/" + u.username + "/muted", !u.muted)), el("button", "btn btn-sm btn-danger", u.banned ? "Разбан" : "Бан", () => cloudSet("users/" + u.username + "/banned", !u.banned))); if (own) a.append(el("button", "btn btn-sm btn-danger", "Удалить", async () => { if (confirm("Удалить?")) { await cloudSet("streams/" + u.username, null); await cloudSet("users/" + u.username, null); } })); } li.append(inf, a); l.append(li); });
}

function playStream(s) { if (user && s.banned?.includes(user.username)) return alert("Бан!"); activeId = s.id; const v = $("liveVideoPlayer"); $("liveBadge").textContent = "В ЭФИРЕ"; $("liveBadge").style.background = "#eb0400"; updateInfo(s); loadChat(s.id, "chatMessages"); if (s.streamer === user?.username && media) { v.srcObject = media; v.style.display = "block"; $("videoPlaceholder").style.display = "none"; } else peer?.call("mizecraft_" + s.streamer, new MediaStream())?.on("stream", rem => { v.srcObject = rem; v.style.display = "block"; $("videoPlaceholder").style.display = "none"; }); if (!v.srcObject) { v.style.display = "none"; $("videoPlaceholder").style.display = "block"; $("placeholderTitle").textContent = s.title; $("placeholderSub").textContent = "В эфире: " + s.streamer; $("streamCoverPreview").src = s.cover || "logo.png"; } }
function updateInfo(s) { $("infoTitle").textContent = s.title; const st = $("infoStreamer"); st.innerHTML = ""; st.append(userNode(s.streamer, "@")); const c = $("infoCategory"); c.textContent = s.category || "Minecraft"; c.style.display = "inline-block"; $("infoViewers").textContent = getRealViewers(s); $("infoFans").textContent = getTotalFans(s.streamer); $("fanBtn").textContent = user && (users[s.streamer]?.fans || Array()).includes(user.username) ? "Вы фан" : "Стать фаном"; }
function setCategoryFilter(cat, btn) { currentCat = cat; document.querySelectorAll("#catFilters button").forEach(b => b.className = "btn btn-sm btn-secondary"); if (btn) btn.className = "btn btn-sm btn-primary"; renderStreams(); }
function renderStreams() {
    if (activeId && !streams.find(x => x.id === activeId)) resetPlayer();
    const q = ($("searchInput")?.value || "").trim().toLowerCase(), list = streams.filter(s => (currentCat === "all" || (s.category || "Minecraft") === currentCat) && (!q || s.title.toLowerCase().includes(q) || s.streamer.toLowerCase().includes(q)));
    const g = $("streamsGrid"), side = $("sidebarChannels"); if (!g) return; g.innerHTML = ""; side.innerHTML = "";
    list.forEach(s => { const vw = getRealViewers(s), cat = s.category || "Minecraft", c = el("div", "stream-card", "", () => playStream(s)), th = el("div", "card-thumbnail", s.cover ? "" : "Прямой эфир"); if (s.cover) th.style.backgroundImage = "url('" + s.cover + "')"; const b = el("div", "card-body"), m = el("div"), sub = el("div", "card-meta"); sub.append(userNode(s.streamer, "", " • " + cat + " • " + vw + " зрит.")); m.append(el("b", "", s.title), sub); b.append(avatarEl(s.streamer), m); c.append(th, b); g.append(c); const li = el("li", "channel-item", "", () => playStream(s)), inf = el("div", "channel-info"), txt = el("div"), bd = el("b"); bd.append(userNode(s.streamer)); txt.append(bd, el("div", "channel-game", cat + " • " + vw)); inf.append(avatarEl(s.streamer), txt); li.append(inf); side.append(li); });
    if (q) Object.values(users).filter(u => u.username.toLowerCase().includes(q) && !streams.find(s => s.streamer === u.username)).forEach(u => { const c = el("div", "stream-card", "", () => alert("НЕ В ЭФИРЕ")), th = el("div", "card-thumbnail", "НЕ В ЭФИРЕ"), b = el("div", "card-body"), m = el("div"), sub = el("div", "card-meta"); sub.append(userNode(u.username, "", " • Фанов: " + getTotalFans(u.username))); m.append(el("b", "", "Канал"), sub); b.append(avatarEl(u.username), m); c.append(th, b); g.append(c); });
    if (!g.children.length) g.textContent = q ? "Ничего не найдено" : "Нет активных стримов";
}

function sendMessage(e) { e.preventDefault(); if (!user) return openModal("login"); const s = streams.find(x => x.id === activeId); if (!s) return alert("Выберите стрим!"); if (users[user.username]?.muted) return alert("Мут!"); if (s.banned?.includes(user.username) || s.muted?.includes(user.username)) return alert("Бан/мут на стриме!"); postChat(activeId, $("chatInput").value.trim(), "chatMessages"); $("chatInput").value = ""; }
const sendDashMessage = e => { e.preventDefault(); postChat("s_" + user.username, $("dashChatInput").value.trim(), "dashChatBox"); $("dashChatInput").value = ""; };
async function postChat(id, t, box) { if (!t) return; const m = chats[id] ? Object.values(chats[id]) : Array(); m.push({ u: user.username, t }); await cloudSet("chats/" + id, m); loadChat(id, box); }
function loadChat(id, boxId) { const b = $(boxId); if (!b) return; b.innerHTML = ""; (chats[id] ? Object.values(chats[id]) : Array()).forEach(m => { const r = el("div"), a = el("b"); a.style.color = "var(--accent)"; a.append(userNode(m.u, "", ": ")); r.append(a, document.createTextNode(m.t)); b.append(r); }); b.scrollTop = b.scrollHeight; }

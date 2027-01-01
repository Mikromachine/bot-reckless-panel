/* Bot Reckless : panel de la tribu Nerakha.
   Règle de sécurité : tout ce qui vient de la base est écrit par des joueurs, donc jamais fiable.
   - les morceaux de page se fabriquent avec h`...`, qui neutralise chaque valeur insérée ;
   - rendre() refuse tout le reste ;
   - la page elle-même (balise Content-Security-Policy) interdit tout code hors de ces fichiers. */
"use strict";
(() => {
if (top !== self) { document.documentElement.replaceChildren(); return; }      // jamais dans le cadre d'un autre site

// ------------------------------------------------------------------ affichage sûr
const POLITIQUE = window.trustedTypes ? trustedTypes.createPolicy("nerakha", { createHTML: s => s }) : { createHTML: s => s };
class Html { constructor(s) { this.s = s; } }
const esc = s => String(s ?? "").replace(/[&<>"'`=/]/g, c => "&#" + c.charCodeAt(0) + ";");
const val = v => v instanceof Html ? v.s : Array.isArray(v) ? v.map(val).join("") : v === null || v === undefined || v === false ? "" : esc(v);
const h = (p, ...v) => new Html(p.reduce((a, s, i) => a + s + (i < v.length ? val(v[i]) : ""), ""));
const borne = (n, a, b) => Math.min(b, Math.max(a, Number(n) || 0));
function rendre(el, x) {
  if (!(x instanceof Html)) throw new TypeError("texte non protégé");
  el.innerHTML = POLITIQUE.createHTML(x.s);
  el.querySelectorAll("[data-l]").forEach(e => { e.style.width = borne(e.dataset.l, 0, 100) + "%"; });
  el.querySelectorAll("[data-h]").forEach(e => { e.style.height = borne(e.dataset.h, 0, 100) + "%"; });
}
const $ = id => document.getElementById(id);
const ico = n => h`<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;

// ------------------------------------------------------------------ connexion
const BASE = "https://tuzelgwatracdhwbnvhy.supabase.co";
const CLE = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR1emVsZ3dhdHJhY2Rod2Judmh5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQzMjQwOTIsImV4cCI6MjEwOTkwMDA5Mn0.vp3voTjOuClvd2nCDugU1nK-95Flw_Tn8PDgEDMvLls";
let memoire; try { memoire = window.sessionStorage; } catch (e) { memoire = undefined; }
// accès oublié à la fermeture de l'onglet ; pas de renouvellement : le jeton permanent reste dans le bot
const sb = supabase.createClient(BASE, CLE, { auth: { storage: memoire, persistSession: true, autoRefreshToken: false, detectSessionInUrl: true } });

const ACT = { orpaillage: "Orpaillage", vanille: "Récolte", frangipanier: "Frangipanier", plantation: "Plantation" };
const QT = { timing: "Cercle (Espace)", hold: "Maintien", alternate: "Alternance", sequence: "Série", "?": "Inconnu" };
const KIND = { cycle: ["Cycle terminé", "p-gold"], qte_fail: ["QTE raté", "p-bad"], start: ["Démarrage", "p-ok"], stop: ["Arrêt", "p-mut"], fill: ["Seau rempli", "p-tq"], command: ["Ordre de l'admin", "p-warn"], repas: ["Repas", "p-ok"], alerte: ["Alerte", "p-warn"], error: ["Erreur", "p-bad"] };
const RKIND = { qte_rate: ["QTE raté", "p-bad"], qte_manquant: ["QTE manquant", "p-warn"], touche_inconnue: ["Touche inconnue", "p-warn"], timing: ["Timing", "p-warn"], detection: ["Détection", "p-warn"], manuel: ["Signalé par le joueur", "p-gold"], diagnostic: ["Vérification de config", "p-mut"] };
const RSTAT = { nouveau: ["À traiter", "p-bad"], vu: ["Vu", "p-warn"], corrige: ["Corrigé", "p-ok"] };
const LACT = { alertes: ["Alertes Discord", "p-tq"], inscription: ["Inscription", "p-gold"], autorise: ["Autorisé", "p-ok"], bloque: ["Bloqué", "p-bad"], refuse: ["Refusé", "p-bad"], expire: ["Accès terminé", "p-warn"], attente: ["Mis en attente", "p-warn"], demande: ["Demande d'accès", "p-gold"], invitation: ["Invitation", "p-tq"], pseudo: ["Pseudo modifié", "p-mut"], note: ["Note", "p-mut"], role: ["Rôle", "p-warn"], version: ["Version", "p-gold"], inscriptions: ["Mode d'inscription", "p-warn"], annonce: ["Annonce", "p-warn"], purge: ["Maintenance", "p-mut"], suppression: ["Compte supprimé", "p-bad"], ordinateur: ["Ordinateur", "p-tq"] };
const ALVL = { info: ["info", "Information"], important: ["alerte", "Important"], maintenance: ["outil", "Maintenance"] };
const de = (table, cle, defaut) => Object.hasOwn(table, cle ?? "") ? table[cle] : defaut;       // jamais « constructor », « __proto__ »...
const nomAct = a => de(ACT, a, a || ""), nomQte = q => de(QT, q, q || "");
const pill = (t, c) => h`<span class="pill ${c}">${t}</span>`;
const pillDe = (table, cle) => { const [t, c] = de(table, cle, [cle || "?", "p-mut"]); return pill(t, c); };

let me = null, profiles = [], status = {}, NOTES = null, view = "dash", DAYS = 7, STATS = null, REL = null, settings = null;
const isAdm = () => !!me && me.role === "admin";

// juste après une mise à jour du site, le navigateur peut garder l'ancienne page quelques minutes : les nouveaux emplacements sont ajoutés
for (const [id, parent, classes] of [["v-access", "main", ""], ["v-public", "body", "login card hidden"]]) if (!$(id)) { const s = document.createElement("section"); s.id = id; s.className = classes; document.querySelector(parent).append(s); }

// ------------------------------------------------------------------ petits outils
function ago(t) { if (!t) return "jamais"; const s = Math.max(0, (Date.now() - new Date(t)) / 1000); return s < 60 ? `il y a ${Math.round(s)} s` : s < 3600 ? `il y a ${Math.round(s / 60)} min` : s < 86400 ? `il y a ${Math.round(s / 3600)} h` : jour(t); }
const jour = t => new Date(t).toLocaleDateString("fr-FR");
const fmt = t => new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
function dur(s) { s = Math.round(s || 0); if (s < 60) return s ? "< 1 min" : "0 min"; const m = Math.round(s / 60); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0"); }
const nf = n => (Number(n) || 0).toLocaleString("fr-FR");
const pl = (n, mot, plus = "s") => nf(n) + " " + mot + (n > 1 ? plus : "");
const online = st => !!st && Date.now() - new Date(st.updated_at) < 60000;
const nomP = p => p.pseudo || p.email || "Joueur";
const pname = uid => { const p = profiles.find(p => p.id === uid); return p ? nomP(p) : me && uid === me.id ? nomP(me) : "?"; };
function rateOf(q, f) { const ok = Math.max(0, (q || 0) - (f || 0)), n = ok + (f || 0); return n ? Math.floor(ok * 1000 / n) / 10 : null; }
const niveau = r => r === null ? "" : r >= 95 ? "ok" : r >= 85 ? "warn" : "bad";
const pct = r => String(r).replace(".", ",") + " %";
/** « aujourd'hui à 14:05 », « demain à 14:05 », « le 08/01 à 14:05 » */
function quand(t) { const d = new Date(t), n = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000), h_ = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); return (n === 0 ? "aujourd'hui" : n === 1 ? "demain" : n === -1 ? "hier" : "le " + d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" })) + " à " + h_; }
const jusqua = t => quand(t).replace(/^aujourd'hui à /, "jusqu'à ").replace(/^(demain|hier) à /, "jusqu'à $1 ").replace(/^le /, "jusqu'au ");
const dayKey = d => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
const orDe = x => x.or ?? Math.round(Math.max(0, (x.qte ?? x.q ?? 0) - (x.fails ?? x.f ?? 0)) * 2 / 3);      // estimation tant que la base ne compte pas l'or
const cmpv = (a, b) => { const x = String(a || "0").split(".").map(Number), y = String(b || "0").split(".").map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
const lienSur = u => /^https:\/\//.test(u || "") ? u : "";
const imageSure = u => String(u || "").startsWith(BASE + "/storage/") ? u : "";
const chargement = h`<div class="vide">Chargement...</div>`;
const vide = t => h`<div class="vide">${t}</div>`;
const lien = (id, texte) => h`<button type="button" class="nom" data-do="fiche" data-id="${id}">${texte}</button>`;

let minuteur;
function dire(texte, non) { const d = $("dit"); d.textContent = texte; d.classList.toggle("non", !!non); d.classList.remove("hidden"); clearTimeout(minuteur); minuteur = setTimeout(() => d.classList.add("hidden"), non ? 6000 : 3000); }
async function faire(p, bien) { const { error } = await p; if (error) { dire(error.message, true); return false; } if (bien) dire(bien); return true; }
async function copier(texte, bien) { try { await navigator.clipboard.writeText(texte); dire(bien); } catch (e) { boite({ titre: "À copier", champ: texte, seul: true, ok: "Fermer" }); } }

/** Question par-dessus la page. -> texte saisi, true, ou null si on annule. corps + lire : petit formulaire (lire() renvoie les réponses, ou rien s'il manque quelque chose). */
function boite(o) {
  return new Promise(fin => {
    const F = $("boite"), avant = document.activeElement, saisie = o.champ !== undefined;
    rendre(F, h`<div class="card petite"><h2>${o.titre}</h2>${o.texte ? h`<p class="note">${o.texte}</p>` : ""}${saisie ? h`<input id="bx" class="w100" maxlength="${o.maxi || 5000}" value="${o.champ}">` : ""}${o.corps || ""}
      <div class="actions">${o.seul ? "" : h`<button type="button" class="b" id="bnon">Annuler</button>`}<button type="button" class="b ${o.danger ? "rouge" : "g"}" id="boui">${o.ok || "Valider"}</button></div></div>`);
    const fermer = v => { F.classList.add("hidden"); F.onkeydown = F.onclick = null; if (avant && avant.focus) avant.focus(); fin(v); };
    $("boui").onclick = () => { const v = o.lire ? o.lire() : saisie ? $("bx").value : true; if (v !== undefined) fermer(v); };
    if ($("bnon")) $("bnon").onclick = () => fermer(null);
    F.onkeydown = e => { if (e.key === "Escape") { e.stopPropagation(); fermer(null); } if (e.key === "Enter" && (saisie || o.lire && e.target.tagName === "INPUT")) { e.preventDefault(); $("boui").click(); } };
    F.onclick = e => { if (e.target === F) fermer(null); };
    F.classList.remove("hidden"); (saisie ? $("bx") : o.corps && F.querySelector(".prem") || $("boui")).focus(); if (saisie) $("bx").select();
  });
}
const fermerFiche = () => $("fiche").classList.add("hidden");
function ouvrirFiche(x) { rendre($("fiche"), x); $("fiche").classList.remove("hidden"); }

// bulles d'aide : « titre|texte », toujours affiché comme du texte
document.addEventListener("mousemove", e => {
  const B = $("bulle"), t = e.target.closest && e.target.closest("[data-tip]");
  if (!t) return B.classList.add("hidden");
  const [a, b] = t.dataset.tip.split("|"), g = document.createElement("b"); g.textContent = a;
  B.replaceChildren(...(b === undefined ? [a] : [g, b])); B.classList.remove("hidden");
  B.style.left = Math.max(6, Math.min(innerWidth - B.offsetWidth - 8, e.clientX + 12)) + "px"; B.style.top = Math.max(6, e.clientY - B.offsetHeight - 12) + "px";
});

// ------------------------------------------------------------------ graphiques et éléments
function vbars(l, unite) {
  const mx = Math.max(1, ...l.map(i => i.v)), pas = Math.ceil(l.length / 14);
  return h`<div class="vbars">${l.map(i => h`<div class="c ${i.v ? "" : "z"}" data-tip="${String(i.full || i.l).replaceAll("|", " ")}|${nf(i.v)} ${unite}${i.extra ? ", " + i.extra : ""}"><i data-h="${Math.max(1.5, i.v * 100 / mx)}"></i></div>`)}</div><div class="xl">${l.map((i, k) => h`<span>${k % pas ? "" : i.l}</span>`)}</div>`;
}
function hbars(l, vide_) {
  const mx = Math.max(1, ...l.map(i => i.v));
  return l.length ? h`${l.map(i => h`<div class="hbar"><span>${i.l}</span><div class="jauge"><i data-l="${i.v * 100 / mx}"></i></div><span class="r num">${nf(i.v)}</span></div>`)}` : vide(vide_ || "Rien sur la période.");
}
const rateCell = r => r === null ? h`<span class="note">\u2013</span>` : h`<span class="taux"><span class="jauge"><i class="f-${niveau(r)}" data-l="${r}"></i></span><b class="num t-${niveau(r)}">${pct(r)}</b></span>`;
const kpi = (l, v, s, c) => h`<div class="card kpi"><div class="l">${l}</div><div class="v ${c ? "t-" + c : ""}">${v}</div>${s ? h`<div class="s">${s}</div>` : ""}</div>`;
const triees = o => Object.entries(o || {}).sort((a, b) => b[1] - a[1]);
function etatBot(p) { const s = status[p.id] || {}; return !p.allowed ? pillDe(STATUTS, statut(p)) : !online(s) ? pill("Hors ligne", "p-mut") : s.running ? pill("En cours", "p-ok") : pill("À l'arrêt", "p-warn"); }
const btnAcces = p => p.role === "admin" ? "" : h`<button type="button" class="b ${p.allowed ? "t-bad" : "t-ok"}" data-do="decider" data-id="${p.id}" data-v="${p.allowed ? "bloquer" : "accepter"}">${p.allowed ? "Bloquer" : statut(p) === "bloque" ? "Débloquer" : "Autoriser"}</button>`;

// ------------------------------------------------------------------ pages
const VIEWS = {
  dash: { i: "accueil", t: () => isAdm() ? "Tableau de bord" : "Mon espace", s: () => isAdm() ? "Vue d'ensemble de tous les bots du serveur" : "Tes statistiques et l'état de ton bot", periode: true, f: () => loadDash() },
  live: { i: "direct", t: () => "En direct", s: () => "Les bots en temps réel", adm: true, f: () => renderLive() },
  players: { i: "joueurs", t: () => "Joueurs", s: () => "Leurs chiffres, leur bot, et l'aide à distance", adm: true, f: () => loadPlayers() },
  access: { i: "bloque", t: () => "Accès", s: () => "Qui peut utiliser le bot : demandes, blocages, invitations", adm: true, f: () => loadAcces() },
  qte: { i: "qte", t: () => "Analyse QTE", s: () => "Réussite par type, par version et par écran", adm: true, periode: true, f: () => loadQte() },
  rank: { i: "classement", t: () => "Classement", s: () => "Les meilleurs farmeurs du serveur", periode: true, f: () => loadRank() },
  reports: { i: "rapports", t: () => isAdm() ? "Rapports" : "Mes rapports", s: () => isAdm() ? "QTE ratés, problèmes signalés et vérifications" : "Tes vérifications et problèmes signalés", f: () => loadReports() },
  history: { i: "historique", t: () => "Historique", s: () => "Tous les événements envoyés par les bots", f: () => loadHistory() },
  telegrams: { i: "telegrammes", t: () => "Télégrammes", s: () => "Le carnet d'adresses du serveur, et ton carnet privé", f: () => loadTelegrams() },
  log: { i: "journal", t: () => "Journal admin", s: () => "Qui a fait quoi, et quand", adm: true, f: () => loadLog() },
  settings: { i: "parametres", t: () => "Paramètres", s: () => "Annonce, alertes, mises à jour et ménage", adm: true, f: () => loadSettings() },
  download: { i: "telecharger", t: () => "Télécharger", s: () => "Le bot et ses mises à jour", f: () => loadRelease() }
};
function buildNav() {
  const ordre = isAdm() ? ["dash", "live", "players", "access", "qte", "rank", "", "reports", "history", "telegrams", "", "log", "settings", "download"] : ["dash", "rank", "history", "reports", "telegrams", "download"];
  rendre($("nav"), h`${ordre.map(v => !v ? h`<hr>` : h`<button type="button" data-do="vue" data-v="${v}">${ico(VIEWS[v].i)}<span>${VIEWS[v].t()}</span>${v === "reports" ? h`<span class="badge hidden" id="rep-badge"></span>` : v === "access" ? h`<span class="badge hidden" id="pend-badge"></span>` : ""}</button>`)}`);
  rendre($("period"), h`${[[1, "Aujourd'hui"], [7, "7 jours"], [30, "30 jours"]].map(([d, l]) => h`<button type="button" data-do="periode" data-v="${d}" class="${d === DAYS ? "on" : ""}">${l}</button>`)}`);
}
function show(v) {
  if (!Object.hasOwn(VIEWS, v) || VIEWS[v].adm && !isAdm()) v = "dash";
  view = v; const V = VIEWS[v];
  document.querySelectorAll("#nav button").forEach(b => { b.classList.toggle("on", b.dataset.v === v); if (b.dataset.v === v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  Object.keys(VIEWS).forEach(x => $("v-" + x).classList.toggle("hidden", x !== v));
  $("title").textContent = V.t(); $("subtitle").textContent = V.s(); $("period").classList.toggle("hidden", !V.periode);
  V.f(); window.scrollTo(0, 0);
}

// ------------------------------------------------------------------ données
async function loadProfiles() {
  const [{ data }, notes] = await Promise.all([sb.from("profiles").select("*").order("created_at"), isAdm() ? sb.from("admin_notes").select("*") : Promise.resolve({ error: true })]);
  profiles = data || []; const moi = me && profiles.find(p => p.id === me.id); if (moi) me = moi;
  NOTES = notes.error || !Array.isArray(notes.data) ? null : Object.fromEntries(notes.data.map(n => [n.user_id, n.note]));      // null : ancienne base, note dans le profil
}
const noteDe = p => (NOTES ? NOTES[p.id] : p.admin_note) || "";
async function loadStatus() { const { data } = await sb.from("bot_status").select("*"); status = {}; (data || []).forEach(s => { status[s.user_id] = s; }); }
async function stats(jours, uid) { const { data, error } = await sb.rpc("panel_stats", { p_days: jours, p_user: uid || null }); if (error) console.error(error.message); return error ? null : data; }
async function loadRelease() {
  const { data } = await sb.from("app_release").select("*").eq("id", 1).maybeSingle();
  if (data) { REL = data; $("rel-info").textContent = `Version ${data.version}, publiée ${ago(data.updated_at)}.` + (data.notes ? " " + data.notes : ""); const u = lienSur(data.download_url || data.url); if (u) $("dl").href = u; }
}
async function loadSettingsRow() {
  const { data } = await sb.from("app_settings").select("*").eq("id", 1).maybeSingle(); settings = data;
  rendre($("banner"), data && data.announce ? banniere(data.announce, data.announce_level) : h``);
}
function banniere(t, l) { const [i, n] = de(ALVL, l, ALVL.info); return h`<div class="banniere ${de(ALVL, l) ? l : "info"}">${ico(i)}<div><b>${n}</b>${t}</div></div>`; }
function fillDays(jours, n) {
  const m = new Map((jours || []).map(d => [d.d, d])), out = [];
  for (let i = n - 1; i >= 0; i--) { const dt = new Date(Date.now() - i * 86400000), d = m.get(dayKey(dt)) || { c: 0, q: 0 }; out.push({ l: dt.toLocaleDateString("fr-FR", n > 14 ? { day: "2-digit" } : { day: "2-digit", month: "2-digit" }), full: dt.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }), v: d.c, extra: nf(d.q) + " QTE" }); }
  return out;
}
const hours = l => { const m = new Map((l || []).map(x => [x.h, x.c])); return Array.from({ length: 24 }, (_, i) => ({ l: i + "h", full: `${i} h à ${i + 1} h`, v: m.get(i) || 0 })); };

// ------------------------------------------------------------------ en direct
function botCard(p) {
  const s = status[p.id] || {}, ol = online(s);
  const infos = [s.water != null ? `Eau ${s.water} %` : "", s.bucket_left != null && s.activity === "orpaillage" ? `Seau ${s.bucket_left}/5` : "", s.last_qte ? `Dernier QTE : ${nomQte(s.last_qte)}` : ""].filter(Boolean).join(" \u00b7 ");
  const bas = n => n <= 10 ? "t-bad" : n <= 35 ? "t-warn" : "", vie = s.faim != null && s.soif != null ? h`<div class="note">Faim <b class="${bas(s.faim)}">${s.faim} %</b> \u00b7 Soif <b class="${bas(s.soif)}">${s.soif} %</b></div>` : "";
  return h`<div class="card bot"><div class="row"><span class="dot ${ol ? "on" : ""}"></span>${lien(p.id, nomP(p))}<div class="sp"></div>${etatBot(p)}</div>
    <div class="meta">${nomAct(s.activity) || "Pas encore lancé"} \u00b7 version ${p.bot_version || "?"} \u00b7 ${ago(s.updated_at)}</div>
    <div class="stats"><div><b>${nf(s.cycles)}</b><span>cycles</span></div><div><b class="t-ok">${nf(s.qte_ok)}</b><span>QTE réussis</span></div><div><b class="t-bad">${nf(s.qte_fail)}</b><span>QTE ratés</span></div></div>
    <div class="note">${infos}</div>${vie}${s.water != null ? h`<div class="jauge"><i class="f-tq" data-l="${s.water}"></i></div>` : ""}
    <div class="msg" title="${s.last_msg}">${s.last_msg}</div>${isAdm() && p.id !== me.id ? h`<div class="row">${btnAcces(p)}<button type="button" class="b" data-do="modifier" data-id="${p.id}">Contrôler</button></div>` : ""}</div>`;
}
function renderLive() {
  const l = profiles.filter(p => isAdm() ? p.allowed || statut(p) !== "robot" && online(status[p.id]) : p.id === me.id).sort((a, b) => online(status[b.id]) - online(status[a.id]));
  rendre($("bots"), l.length ? h`${l.map(botCard)}` : vide("Aucun joueur pour l'instant."));
}

// ------------------------------------------------------------------ tableau de bord
async function loadDash() {
  const el = $("v-dash"); if (!STATS) rendre(el, chargement);
  const [S, L] = await Promise.all([stats(DAYS), isAdm() ? null : sb.rpc("leaderboard", { p_days: DAYS }).then(r => r.data)]);
  if (view !== "dash") return;
  STATS = S; if (!S) return rendre(el, vide("Statistiques indisponibles pour l'instant."));
  const T = S.totals, r = rateOf(T.qte, T.fails), per = DAYS === 1 ? "aujourd'hui" : `${DAYS} derniers jours`;
  const parJour = DAYS === 1 ? h`<h3>Cycles par heure</h3>${vbars(hours(S.hours), "cycles")}` : h`<h3>Cycles par jour</h3>${vbars(fillDays(S.days, DAYS), "cycles")}`;
  const acts = triees(S.acts).map(([k, v]) => ({ l: nomAct(k), v }));
  const kQte = kpi("QTE réussis", r === null ? "\u2013" : pct(r), `${nf(Math.max(0, T.qte - T.fails))} réussis, ${nf(T.fails)} ratés`, niveau(r));
  const pep = orDe(T), kOr = kpi(T.or === undefined ? "Or estimé" : "Or trouvé", nf(pep), `environ ${(pep * 0.15).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} $`, "or");
  if (isAdm()) {
    const on = profiles.filter(p => p.allowed && online(status[p.id])), marche = on.filter(p => status[p.id].running).length;
    const { count } = await sb.from("qte_reports").select("id", { count: "exact", head: true }).eq("status", "nouveau");
    if (view !== "dash") return;
    const u = (S.users || []).filter(x => x.c > 0).sort((a, b) => b.c - a.c).slice(0, 8);
    rendre(el, h`<div class="kpis">${kpi("Bots en ligne", on.length, `${marche} en train de farmer`)}${kpi("Cycles", nf(T.cycles), per)}${kQte}${kpi("Temps de farm", dur(T.farm_s), `${pl(T.sessions, "session")}, ${pl(T.players, "joueur")}`)}${kOr}${kpi("Seaux remplis", nf(T.fills), T.errors ? pl(T.errors, "erreur") : "aucune erreur")}</div>
      <div class="card mb"><h3>À surveiller</h3><div id="alerts">${chargement}</div></div>
      <div class="grid g2"><div class="card">${parJour}</div><div class="card"><h3>Activité selon l'heure</h3>${vbars(hours(S.hours), "cycles")}</div></div>
      <div class="grid g2"><div class="card"><h3>Meilleurs joueurs<span class="sp"></span><button type="button" class="lnk" data-do="vue" data-v="rank">Classement</button></h3>
          ${u.length ? h`<div class="tw"><table><thead><tr><th>Joueur</th><th class="r">Cycles</th><th>QTE réussis</th><th class="r">Temps</th></tr></thead><tbody>${u.map(x => h`<tr><td>${lien(x.u, pname(x.u))}</td><td class="r num">${nf(x.c)}</td><td>${rateCell(rateOf(x.q, x.f))}</td><td class="r note nw">${dur(x.farm_s)}</td></tr>`)}</tbody></table></div>` : vide("Aucun cycle sur la période.")}</div>
        <div class="card"><h3>Cycles par activité</h3>${hbars(acts)}<h3>Bots en ligne<span class="sp"></span><button type="button" class="lnk" data-do="vue" data-v="live">Tout voir</button></h3>
          ${on.length ? on.map(p => h`<div class="row ligneB"><span class="dot on"></span>${lien(p.id, nomP(p))}<span class="note">${nomAct(status[p.id].activity)}</span><div class="sp"></div>${etatBot(p)}</div>`) : vide("Aucun bot en ligne.")}</div></div>`);
    renderAlerts(S, count || 0);
    return;
  }
  const rang = (L || []).findIndex(x => x.me) + 1;
  const { data: diag } = await sb.from("qte_reports").select("id,ts,message").eq("kind", "diagnostic").order("ts", { ascending: false }).limit(1);
  if (view !== "dash") return;
  const d = (diag || [])[0], pb = d ? (String(d.message || "").match(/PROBLEME[^|]*/g) || []).length : 0;
  rendre(el, h`<div class="kpis">${kpi("Cycles", nf(T.cycles), per)}${kOr}${kQte}${kpi("Temps de farm", dur(T.farm_s), pl(T.sessions, "session"))}${kpi("Classement", rang ? (rang === 1 ? "1er" : rang + "e") : "\u2013", rang ? `sur ${pl(L.length, "joueur")}` : "aucun cycle sur la période")}</div>
    ${carteMonAcces()}<div class="grid g2"><div>${botCard(me)}</div><div class="card"><h3>Dernière vérification de config</h3>${d ? h`<p>${pb ? pill(pl(pb, "problème"), "p-bad") : pill("Tout est bon", "p-ok")} <span class="note">${ago(d.ts)}</span></p>${lignesDiag(d.message)}` : h`<p class="note">Aucune vérification pour l'instant. Dans le bot, page Aide, clique sur « Vérifier » avec RedM ouvert.</p>`}</div></div>
    <div class="grid g2"><div class="card">${parJour}</div><div class="card"><h3>QTE ratés par type</h3>${hbars(triees(S.fail_types).map(([k, v]) => ({ l: nomQte(k), v })), "Aucun QTE raté sur la période.")}<h3>Cycles par activité</h3>${hbars(acts)}</div></div>`);
}
const lignesDiag = m => String(m || "").split(" | ").map(x => h`<div class="${/^PROBLEME/.test(x) ? "t-bad" : /^ATTENTION/.test(x) ? "t-warn" : "note"}">${x.replace(/^(OK|ATTENTION|PROBLEME) /, "")}</div>`);

async function renderAlerts(S, nrep) {
  if (!REL) await loadRelease();
  await chargerDemandes();
  const { data: errs } = await sb.from("events").select("user_id,ts,data").eq("kind", "error").gte("ts", new Date(Date.now() - 86400000).toISOString()).order("ts", { ascending: false }).limit(200);
  const el = $("alerts"); if (!el) return;
  const A = [], ajout = (c, i, t, d, b) => A.push(h`<div class="alerte ${c}">${ico(i)}<div class="tx"><b>${t}</b><span>${d}</span></div>${b || ""}</div>`);
  const voir = (id, t = "Fiche") => h`<button type="button" class="b" data-do="fiche" data-id="${id}">${t}</button>`, filtre = (f, t) => h`<button type="button" class="b" data-do="filtre" data-v="${f}">${t}</button>`;
  if (DEMANDES.length) ajout("warn", "attente", DEMANDES.length > 1 ? `${DEMANDES.length} demandes d'accès` : `${DEMANDES[0].pseudo} demande l'accès`, DEMANDES.map(d => d.pseudo + (d.demande ? ` : « ${d.demande} »` : "")).join(", ").slice(0, 300), h`<button type="button" class="b" data-do="acces-onglet" data-v="demandes">Répondre</button>`);
  const parU = new Map(); (errs || []).forEach(e => { if (!parU.has(e.user_id)) parU.set(e.user_id, []); parU.get(e.user_id).push(e); });
  parU.forEach((l, u) => ajout("bad", "alerte", `${pname(u)} : ${pl(l.length, "erreur")} en 24 h`, String((l[0].data && l[0].data.message) || "").slice(0, 140) + " \u00b7 " + ago(l[0].ts), voir(u)));
  (S.users || []).forEach(u => { const r = rateOf(u.q, u.f); if ((u.q || 0) >= 20 && r !== null && r < 90) ajout(r < 75 ? "bad" : "warn", "qte", `${pname(u.u)} : ${pct(r)} de QTE réussis`, `${nf(u.f)} ratés sur la période`, voir(u.u)); });
  (S.users || []).filter(u => enGalere(u.u, u)).forEach(u => ajout("bad", "outil", `${pname(u.u)} : le bot tourne mais ne voit aucun QTE`, `${pl(u.c, "cycle")} sans un seul QTE. Son écran ou ses réglages sont à vérifier.`, voir(u.u)));
  const vieux = profiles.filter(p => isOld(p) && active7(p)); if (vieux.length) ajout("", "maj", `${pl(vieux.length, "joueur")} sur une ancienne version`, vieux.map(p => `${nomP(p)} (${p.bot_version})`).join(", ") + `. Dernière version : ${REL.version}.`, filtre("old", "Voir"));
  const bientot = profiles.filter(p => p.allowed && p.acces_fin && new Date(p.acces_fin) - Date.now() < 3 * 86400000).sort((a, b) => a.acces_fin < b.acces_fin ? -1 : 1); if (bientot.length) ajout("", "attente", "Accès bientôt terminé", bientot.map(p => `${nomP(p)} (${quand(p.acces_fin)})`).join(", "), filtre("limited", "Voir"));
  const bl = profiles.filter(p => statut(p) === "bloque" && online(status[p.id])); if (bl.length) ajout("warn", "bloque", "Bot ouvert par un joueur bloqué", bl.map(nomP).join(", ") + ". Il ne peut rien faire, mais il est là.", h`<button type="button" class="b" data-do="acces-onglet" data-v="bloques">Voir</button>`);
  if (nrep) ajout("warn", "rapports", `${pl(nrep, "rapport")} à traiter`, "QTE ratés, problèmes signalés et vérifications", h`<button type="button" class="b" data-do="rapports" data-v="nouveau">Ouvrir</button>`);
  if (!A.length) ajout("ok", "ok", "Tout va bien", "Aucune erreur, aucun joueur en attente, tout le monde est à jour.");
  rendre(el, h`${A}`);
}

// ------------------------------------------------------------------ analyse QTE
function tableTaux(titre, l) { return h`<div class="tw"><table><thead><tr><th>${titre}</th><th class="r">Joueurs</th><th class="r">QTE</th><th class="r">Ratés</th><th>Réussite</th></tr></thead><tbody>${l.map(r => h`<tr><td><b>${r.n}</b></td><td class="r num">${r.pl}</td><td class="r num">${nf(r.q)}</td><td class="r num">${nf(r.f)}</td><td>${rateCell(rateOf(r.q, r.f))}</td></tr>`)}</tbody></table></div>`; }
function regrouper(S, cle) { const m = new Map(); (S.users || []).forEach(u => { const n = cle(profiles.find(p => p.id === u.u) || {}) || "inconnu"; if (!m.has(n)) m.set(n, { n, pl: 0, q: 0, f: 0 }); const o = m.get(n); o.pl++; o.q += u.q || 0; o.f += u.f || 0; }); return [...m.values()]; }
async function loadQte() {
  const el = $("v-qte"); rendre(el, chargement);
  const S = await stats(DAYS); if (view !== "qte") return;
  if (!S) return rendre(el, vide("Statistiques indisponibles pour l'instant."));
  const n = S.qte_types || {}, f = S.type_fails || {}, tous = S.fail_types || {}, T = S.totals, r = rateOf(T.qte, T.fails);
  const types = Object.keys(QT).filter(k => k !== "?" && (n[k] || tous[k]));
  const vers = (S.versions || []).slice().sort((a, b) => cmpv(b.v, a.v)), ecrans = regrouper(S, p => p.sys_info && p.sys_info.ecran_jeu).sort((a, b) => b.q - a.q);
  const inst = new Map(); profiles.filter(p => p.last_seen && Date.now() - new Date(p.last_seen) < 30 * 86400000).forEach(p => inst.set(p.bot_version || "?", (inst.get(p.bot_version || "?") || 0) + 1));
  const cercle = (S.users || []).filter(u => u.retard != null || u.vit != null);
  rendre(el, h`<div class="kpis">${kpi("QTE joués", nf(T.qte))}${kpi("QTE ratés", nf(T.fails), "", T.fails ? "bad" : "")}${kpi("Réussite", r === null ? "\u2013" : pct(r), "", niveau(r))}${kpi("Cercles ratés", nf(tous.timing), T.fails ? Math.round((tous.timing || 0) * 100 / T.fails) + " % des ratés" : "")}</div>
    <div class="grid g2"><div class="card"><h3>Réussite par type de QTE</h3>${types.length ? h`<div class="tw"><table><thead><tr><th>Type</th><th class="r">Joués</th><th class="r">Ratés</th><th>Réussite</th></tr></thead><tbody>${types.map(k => h`<tr><td>${QT[k]}</td><td class="r num">${nf(n[k])}</td><td class="r num">${nf(tous[k])}</td><td>${rateCell(n[k] ? rateOf(n[k], f[k]) : null)}</td></tr>`)}</tbody></table></div>` : vide("Aucun QTE sur la période.")}</div>
      <div class="card"><h3>Réussite par version du bot</h3>${vers.length ? h`<div class="tw"><table><thead><tr><th>Version</th><th class="r">Cycles</th><th class="r">QTE</th><th class="r">Ratés</th><th>Réussite</th></tr></thead><tbody>${vers.map(v => h`<tr><td><b>${v.v}</b></td><td class="r num">${nf(v.c)}</td><td class="r num">${nf(v.q)}</td><td class="r num">${nf(v.f)}</td><td>${rateCell(rateOf(v.q, v.f))}</td></tr>`)}</tbody></table></div>` : vide("Aucune donnée.")}<p class="note">Pour vérifier qu'une mise à jour améliore vraiment les QTE.</p></div></div>
    <div class="grid g2"><div class="card"><h3>Réussite par taille d'écran</h3>${ecrans.length ? tableTaux("Écran", ecrans) : vide("Aucune donnée.")}<p class="note">Un taux bas sur un seul format veut dire que ses zones d'écran sont à adapter.</p></div>
      <div class="card"><h3>Versions installées (30 jours)</h3>${hbars([...inst].sort((a, b) => cmpv(b[0], a[0])).map(([l, v]) => ({ l, v })))}${REL ? h`<p class="note">Dernière version publiée : ${REL.version}</p>` : ""}
        <h3>Réglage automatique du cercle</h3>${cercle.length ? h`<div class="tw"><table><thead><tr><th>Joueur</th><th class="r">Retard</th><th class="r">Vitesse</th></tr></thead><tbody>${cercle.map(u => h`<tr><td>${lien(u.u, pname(u.u))}</td><td class="r num">${u.retard != null ? u.retard + " ms" : "\u2013"}</td><td class="r num">${u.vit != null ? u.vit + " °/s" : "\u2013"}</td></tr>`)}</tbody></table></div>` : vide("Aucune donnée.")}<p class="note">Un retard très différent des autres peut indiquer un PC lent.</p></div></div>`);
}

// ------------------------------------------------------------------ classement
async function loadRank() {
  const el = $("v-rank"); rendre(el, chargement);
  const { data, error } = await sb.rpc("leaderboard", { p_days: DAYS }); if (view !== "rank") return;
  if (error) return rendre(el, vide(error.message));
  const L = data || [], prec = L.filter(x => x.qte + x.fails >= 20).map(x => ({ ...x, r: rateOf(x.qte, x.fails) })).sort((a, b) => b.r - a.r)[0], long = L.slice().sort((a, b) => b.farm_s - a.farm_s)[0];
  rendre(el, h`<div class="kpis">${kpi("Joueurs classés", L.length)}${kpi("Plus de cycles", L[0] ? L[0].pseudo : "\u2013", L[0] ? nf(L[0].cycles) + " cycles" : "")}${kpi("Meilleure précision", prec ? prec.pseudo : "\u2013", prec ? pct(prec.r) + " de QTE réussis" : "20 QTE minimum")}${kpi("Plus de temps de farm", long ? long.pseudo : "\u2013", long ? dur(long.farm_s) : "")}</div>
    <div class="card"><div class="tw"><table><thead><tr><th>#</th><th>Joueur</th><th class="r">Cycles</th><th class="r">QTE</th><th>Réussite</th><th class="r">Or</th><th class="r">Temps de farm</th></tr></thead><tbody>
      ${L.length ? L.map((x, i) => h`<tr class="${x.me ? "moiL" : ""}"><td><b class="${i < 3 ? "t-or" : "note"}">${i + 1}</b></td><td><b>${x.pseudo}</b> ${x.me ? pill("toi", "p-gold") : ""}</td><td class="r num">${nf(x.cycles)}</td><td class="r num">${nf(x.qte)}</td><td>${rateCell(rateOf(x.qte, x.fails))}</td><td class="r num t-or">${nf(orDe(x))}</td><td class="r note nw">${dur(x.farm_s)}</td></tr>`) : h`<tr><td colspan="7" class="vide">Personne n'a farmé sur la période.</td></tr>`}</tbody></table></div></div>`);
}

// ------------------------------------------------------------------ joueurs
let PSTATS = {}, PF = "all", PSORT = { k: "last", d: -1 }, PSEL = new Set(), PLIST = [];
const isOld = p => !!REL && !!p.bot_version && cmpv(p.bot_version, REL.version) < 0;
const active7 = p => !!p.last_seen && Date.now() - new Date(p.last_seen) < 7 * 86400000;
// des cycles mais aucun QTE : l'écran est mal lu (la plantation n'a jamais de QTE, elle ne compte pas)
const enGalere = (id, u) => (u.c || 0) >= 3 && !(u.q || 0) && (status[id] || {}).activity !== "plantation";
const jeuDe = p => (p.sys_info && p.sys_info.pseudo_jeu) || "";
const doublons = p => { const m = p.sys_info && p.sys_info.machine_id; return m ? profiles.filter(o => o.id !== p.id && o.sys_info && o.sys_info.machine_id === m) : []; };
async function loadPlayers() {
  if (!REL) await loadRelease();
  const [S] = await Promise.all([stats(7), loadDecided()]);
  PSTATS = Object.fromEntries(((S && S.users) || []).map(u => [u.u, u])); renderPlayers();
}
const PFILTERS = { all: ["Tous", p => statut(p) !== "robot"], online: ["En ligne", p => online(status[p.id])], galere: ["En galère", p => enGalere(p.id, PSTATS[p.id] || {})], pending: ["En attente", p => isPending(p)], limited: ["Accès limité", p => p.allowed && !!p.acces_fin], expired: ["Accès terminé", p => statut(p) === "expire"], blocked: ["Bloqués", p => statut(p) === "bloque"], refused: ["Refusés", p => statut(p) === "refuse"], robots: ["Robots", p => statut(p) === "robot"], old: ["Ancienne version", p => isOld(p) && active7(p)], inactive: ["Inactifs 7 j", p => p.allowed && !active7(p)] };
const PCOLS = [["pseudo", "Joueur"], ["status", "État"], ["ver", "Version"], ["c", "Cycles"], ["rate", "QTE réussis"], ["or", "Or"], ["farm", "Temps"], ["last", "Vu"]];
function pval(p, k) {
  const u = PSTATS[p.id] || {};
  switch (k) { case "pseudo": return nomP(p).toLowerCase(); case "status": return isPending(p) ? 0 : !p.allowed ? 1 : online(status[p.id]) ? 3 : 2; case "c": return u.c || 0; case "rate": { const r = rateOf(u.q, u.f); return r === null ? -1 : r; } case "or": return orDe(u); case "farm": return u.farm_s || 0; default: return online(status[p.id]) ? Date.now() : +new Date(p.last_seen || 0); }
}
function renderPlayers() {
  const q = $("p-q").value.toLowerCase().trim(), nb = Object.fromEntries(Object.entries(PFILTERS).map(([k, [, f]]) => [k, profiles.filter(f).length]));
  rendre($("p-chips"), h`<div class="seg">${Object.entries(PFILTERS).filter(([k]) => nb[k] || k === "all" || k === PF).map(([k, [l]]) => h`<button type="button" class="${PF === k ? "on" : ""}" data-do="filtre" data-v="${k}">${l} ${nb[k]}</button>`)}</div>`);
  const on = profiles.filter(p => p.allowed && online(status[p.id])), ok = profiles.filter(p => p.allowed);
  rendre($("p-kpis"), h`${kpi("Joueurs autorisés", ok.length, `${pl(ok.filter(active7).length, "actif")} sur 7 jours`)}${kpi("En ligne", on.length, `${on.filter(p => status[p.id].running).length} en train de farmer`)}${kpi("En attente", nb.pending, de(MODES, modeIns(), MODES.validation)[0].toLowerCase(), nb.pending ? "warn" : "")}${kpi("Bloqués", nb.blocked)}${kpi("Ancienne version", nb.old, REL ? "dernière : " + REL.version : "", nb.old ? "warn" : "")}`);
  const l = profiles.filter(PFILTERS[PF][1]).filter(p => !q || [p.pseudo, p.email, p.pc_info, noteDe(p), p.bot_version, jeuDe(p)].some(x => String(x || "").toLowerCase().includes(q)));
  l.sort((a, b) => (PSORT.k === "ver" ? cmpv(a.bot_version, b.bot_version) : (x => x)(pval(a, PSORT.k) > pval(b, PSORT.k) ? 1 : pval(a, PSORT.k) < pval(b, PSORT.k) ? -1 : 0)) * PSORT.d);
  PLIST = l.map(p => p.id);
  rendre($("p-head"), h`<tr><th><input type="checkbox" data-chg="tous" aria-label="Tout sélectionner" ${PLIST.length && PLIST.every(id => PSEL.has(id)) ? h`checked` : ""}></th>${PCOLS.map(([k, t]) => h`<th class="${["c", "rate", "or", "farm"].includes(k) ? "r" : ""}"><button type="button" class="nom ${PSORT.k === k ? "t-or" : ""}" data-do="tri" data-v="${k}">${t}${PSORT.k === k ? (PSORT.d > 0 ? " \u2191" : " \u2193") : ""}</button></th>`)}<th></th></tr>`);
  const att = profiles.filter(isPending); $("p-bulk").classList.toggle("hidden", !att.length);
  rendre($("p-bulk"), att.length ? h`${pill(pl(att.length, "joueur") + " en attente", "p-warn")}<span class="note">${att.map(nomP).join(", ")}</span><div class="sp"></div><button type="button" class="b t-ok" data-do="tout-autoriser">Tout autoriser</button>` : h``);
  rendre($("ptab"), l.length ? h`${l.map(p => {
    const u = PSTATS[p.id] || {}, r = rateOf(u.q, u.f), ol = online(status[p.id]), dd = doublons(p), note = noteDe(p);
    return h`<tr><td><input type="checkbox" data-chg="choix" data-id="${p.id}" aria-label="Sélectionner" ${PSEL.has(p.id) ? h`checked` : ""}></td>
      <td><div class="row"><span class="dot ${ol ? "on" : ""}"></span>${lien(p.id, nomP(p))}${p.role === "admin" ? pill("Admin", "p-gold") : ""}${enGalere(p.id, u) ? h`<span class="pill p-bad" data-tip="Le bot tourne mais ne voit aucun QTE : écran ou réglages à vérifier">En galère</span>` : ""}${dd.length ? h`<span class="pill p-warn" data-tip="Même PC que : ${dd.map(nomP).join(", ")}">Doublon ?</span>` : ""}${note ? h`<span class="t-or" data-tip="${note}">${ico("note")}</span>` : ""}</div><div class="note">${[jeuDe(p), p.pc_info || p.email].filter(Boolean).join(" \u00b7 ")}</div></td>
      <td>${etatBot(p)}${finAcces(p) ? h`<div class="note nw">${finAcces(p)}</div>` : ""}</td><td>${isOld(p) ? pill(p.bot_version, "p-warn") : h`<span class="note">${p.bot_version || "?"}</span>`}</td>
      <td class="r num">${u.c ? nf(u.c) : "\u2013"}</td><td class="r num">${r === null ? "\u2013" : h`<b class="t-${niveau(r)}">${pct(r)}</b>`}</td><td class="r num t-or">${orDe(u) ? nf(orDe(u)) : "\u2013"}</td><td class="r note nw">${u.farm_s ? dur(u.farm_s) : "\u2013"}</td><td class="note nw">${ol ? "maintenant" : ago(p.last_seen)}</td>
      <td class="r nw"><button type="button" class="b" data-do="modifier" data-id="${p.id}">Modifier</button></td></tr>`; })}` : h`<tr><td colspan="10" class="vide">Aucun joueur pour ce filtre.</td></tr>`);
  renderSelBar();
}
const choisis = () => profiles.filter(p => PSEL.has(p.id) && p.id !== me.id && p.role !== "admin");
function renderSelBar() {
  $("p-selbar").classList.toggle("hidden", !PSEL.size); const n = choisis().length;
  rendre($("p-selbar"), PSEL.size ? h`${pill(pl(PSEL.size, "sélectionné"), "p-gold")}<div class="sp"></div><button type="button" class="b t-ok" data-do="lot" data-v="accepter">Autoriser (${n})</button><button type="button" class="b t-bad" data-do="lot" data-v="bloquer">Bloquer (${n})</button><button type="button" class="b" data-do="lot-rien">Annuler</button>` : h``);
}
async function rafraichir() { await loadProfiles(); fillUserSelects(); if (["players", "live", "dash", "access"].includes(view)) VIEWS[view].f(); else chargerDemandes(); }
function fillUserSelects() {
  for (const id of ["h-user", "rp-user"]) { const s = $(id), avant = s.value; rendre(s, h`<option value="">Tous les joueurs</option>${profiles.map(p => h`<option value="${p.id}">${nomP(p)}</option>`)}`); s.value = avant; s.classList.toggle("hidden", !isAdm()); }
}
function sysBlock(p) {
  const s = p.sys_info; if (!s) return h`<p class="note">Pas encore d'infos techniques : elles arrivent quand le bot se connecte.</p>`;
  const l = [["Pseudo en jeu", s.pseudo_jeu], ["Écran du jeu", s.ecran_jeu], ["Autres écrans", (Array.isArray(s.ecrans) ? s.ecrans : []).join(", ")], ["Carte graphique", s.gpu], ["Processeur", s.cpu], ["Mémoire", s.ram_go ? s.ram_go + " Go" : ""], ["Windows", s.os], ["Clavier", s.clavier], ["Nom du PC", s.pc], ["Droits admin", s.admin == null ? "" : s.admin ? "oui" : "non"]];
  return h`<dl class="kv">${l.filter(r => r[1] != null && r[1] !== "").map(([a, b]) => h`<dt>${a}</dt><dd>${typeof b === "object" ? JSON.stringify(b) : b}</dd>`)}</dl>`;
}
function editPlayer(id) {
  const p = profiles.find(x => x.id === id); if (!p) return;
  const s = status[id] || {}, dd = doublons(p), moi = p.id === me.id;
  ouvrirFiche(h`<div class="card moyenne"><div class="row"><h2>${nomP(p)}</h2>${etatBot(p)}<div class="sp"></div><button type="button" class="ico" data-do="fermer" aria-label="Fermer">${ico("fermer")}</button></div>
    ${zoneAcces(p)}<div class="zone"><h3>Contrôle à distance</h3><div class="row">${[["start", "Démarrer", "jouer"], ["stop", "Arrêter", "stop"], ["restart", "Relancer", "relancer"]].map(([c, t, i]) => h`<button type="button" class="b" data-do="ordre" data-id="${id}" data-v="${c}">${ico(i)}${t}</button>`)}</div>
      <div class="row outils"></div><div class="row"><select id="cd-act" class="flex1" aria-label="Activité">${Object.entries(ACT).map(([k, v]) => h`<option value="${k}">${v}</option>`)}</select><button type="button" class="b" data-do="ordre-activite" data-id="${id}">Changer d'activité</button></div>
      <div class="row outils"></div><div class="row"><input id="cd-msg" class="flex1" maxlength="400" placeholder="Message à afficher au joueur"><button type="button" class="b" data-do="ordre-message" data-id="${id}">${ico("message")}Envoyer</button></div>
      <p class="note" id="cd-res">Le bot reçoit l'ordre en 8 secondes environ, s'il est ouvert. Le joueur peut refuser le contrôle à distance dans ses réglages.</p></div>
    <label class="f" for="ed-ps">Pseudo</label><input id="ed-ps" class="w100" maxlength="32" value="${p.pseudo}">
    <label class="f" for="ed-note">Note, visible par toi seul</label><textarea id="ed-note" maxlength="1000" placeholder="Ex : Yaya = John Smith en jeu, ami de Bob">${noteDe(p)}</textarea>
    ${dd.length ? h`<div class="alerte warn">${ico("doublon")}<div class="tx"><b>Doublon possible</b><span>Même PC que : ${dd.map(o => h`${lien(o.id, nomP(o))} `)}</span></div></div>` : ""}
    <div class="fsec"><h3>PC du joueur</h3>${sysBlock(p)}<p class="note">Version ${p.bot_version || "?"}, inscrit le ${jour(p.created_at)}.</p></div><div id="ed-history" class="fsec"></div>
    <div class="err" id="ed-err"></div><div class="actions">${!moi && p.role !== "admin" ? h`<button type="button" class="b t-bad" data-do="supprimer-joueur" data-id="${id}">Supprimer ce compte</button><div class="sp"></div>` : ""}<button type="button" class="b" data-do="fermer">Annuler</button><button type="button" class="b g" data-do="enregistrer-joueur" data-id="${id}">Enregistrer</button></div></div>`);
  if (de(ACT, s.activity)) $("cd-act").value = s.activity;
  Promise.all([sb.from("events").select("ts,data").eq("user_id", id).eq("kind", "error").order("ts", { ascending: false }).limit(5), sb.from("qte_reports").select("id,ts,kind,status").eq("user_id", id).order("ts", { ascending: false }).limit(5)]).then(([e, r]) => {
    const el = $("ed-history"); if (!el) return;
    rendre(el, h`<h3>Dernières erreurs</h3>${(e.data || []).length ? e.data.map(x => h`<div class="note">${ago(x.ts)} : ${String((x.data && x.data.message) || "erreur").slice(0, 120)}</div>`) : h`<p class="note">Aucune.</p>`}<h3>Derniers rapports</h3>${(r.data || []).length ? r.data.map(x => h`<div class="note"><button type="button" class="lnk" data-do="rapport" data-id="${x.id}">n° ${x.id}</button> ${ago(x.ts)} ${pillDe(RKIND, x.kind)}</div>`) : h`<p class="note">Aucun.</p>`}`);
  });
}
async function enregistrerJoueur(id) {
  const ps = $("ed-ps").value.trim().replace(/\s+/g, " "), note = $("ed-note").value.trim() || null; if (ps.length < 2) { $("ed-err").textContent = "Le pseudo est trop court."; return; }
  const v = { pseudo: ps }; if (!NOTES) v.admin_note = note;
  if (!await faire(sb.from("profiles").update(v).eq("id", id))) return;
  if (NOTES && !await faire(note ? sb.from("admin_notes").upsert({ user_id: id, note }) : sb.from("admin_notes").delete().eq("user_id", id))) return;
  fermerFiche(); dire("Enregistré"); await rafraichir();
}
async function ordre(id, cmd, arg) {
  const el = $("cd-res"); if (el) { el.className = "note"; el.textContent = "Envoi..."; }
  const { error } = await sb.rpc("admin_command", { p_user: id, p_cmd: cmd, p_arg: arg || null });
  if (el) { el.className = error ? "t-bad" : "t-ok"; el.textContent = error ? error.message : "Ordre envoyé."; }
}

// ------------------------------------------------------------------ accès au bot
// C'est la base qui décide (« statut »). Sur une base plus ancienne, on ne connaît que « allowed » et le journal.
const STATUTS = { attente: ["En attente", "p-warn"], actif: ["Autorisé", "p-ok"], bloque: ["Bloqué", "p-bad"], refuse: ["Refusé", "p-bad"], expire: ["Accès terminé", "p-warn"], robot: ["Robot", "p-mut"] };
const MODES = { libre: ["Libres", "Celui qui choisit un pseudo utilise le bot tout de suite. Tu peux le bloquer après."], validation: ["Sur validation", "Tu acceptes chaque nouveau joueur. C'est le plus sûr."], ferme: ["Fermées", "Personne ne s'inscrit, sauf avec une invitation."] };
const DUREES = [["24", "24 heures"], ["72", "3 jours"], ["168", "7 jours"], ["720", "30 jours"], ["2160", "3 mois"]];
const MOTIFS = ["Triche", "Revend ou partage le bot", "Manque de respect", "Inactif depuis longtemps"];
const ADRESSE = location.origin + location.pathname.replace(/index\.html$/, ""), TITRE = document.title;
let DECIDED = new Set(), DEMANDES = [], DEM_CLE = null, ORDIS = null, INVITS = null, ONGLET = "demandes";
const V46 = () => !!me && me.statut !== undefined;
const statut = p => p.role === "admin" ? "actif" : p.statut || (p.allowed ? "actif" : DECIDED.has(p.id) ? "bloque" : "attente");
const isPending = p => statut(p) === "attente";
const modeIns = () => (settings && settings.inscriptions) || (settings && !settings.auto_allow ? "validation" : "libre");
const finAcces = p => p.allowed && p.acces_fin ? jusqua(p.acces_fin) : statut(p) === "bloque" && p.bloque_fin ? jusqua(p.bloque_fin) : "";
function detailAcces(p) {
  const raison = p.motif ? `Raison : ${p.motif}.` : "", le = p.statut_le ? ` depuis le ${jour(p.statut_le)}` : "";
  return { actif: p.acces_fin ? `Accès ${jusqua(p.acces_fin)}.` : "Accès sans limite de durée.", attente: `Attend ta réponse${le}.`, bloque: `Son ordinateur est refusé ${p.bloque_fin ? jusqua(p.bloque_fin) : "pour de bon"}${le}. ${raison}`,
    refuse: `Refusé${le}. ${raison}`, expire: `Son accès s'est terminé ${p.acces_fin ? quand(p.acces_fin) : ""}.`, robot: "Machine d'analyse d'un antivirus : elle ne peut rien faire, et elle est effacée au bout de 3 jours." }[statut(p)] || "";
}
async function loadDecided() { if (V46()) return; const { data } = await sb.from("admin_log").select("target_id").in("action", ["autorise", "bloque"]); DECIDED = new Set((data || []).map(x => x.target_id)); }

function choixInscriptions() {
  const a = modeIns();
  return h`<div class="choix">${Object.entries(MODES).filter(([k]) => V46() || k !== "ferme").map(([k, [t, d]]) => h`<label class="opt ${k === a ? "on" : ""}"><input type="radio" name="st-ins" value="${k}" data-chg="inscriptions" ${k === a ? h`checked` : ""}><span><b>${t}</b><span class="note">${d}</span></span></label>`)}</div>`;
}
function zoneAcces(p) {
  if (p.role === "admin") return h`<p class="note fsec">Compte administrateur : il a toujours accès.</p>`;
  const b = (v, t, c) => h`<button type="button" class="b ${c}" data-do="decider" data-id="${p.id}" data-v="${v}">${t}</button>`, s = statut(p), non = b("bloquer", "Bloquer", "t-bad");
  const l = { actif: [V46() ? b("duree", p.acces_fin ? "Changer la durée" : "Limiter la durée") : "", non], attente: [b("accepter", "Accepter", "t-ok"), b("refuser", "Refuser"), non], refuse: [b("accepter", "Accepter", "t-ok"), non],
    bloque: [b("accepter", "Débloquer", "t-ok"), V46() ? b("bloquer", "Changer la raison ou la durée") : ""], expire: [b("accepter", "Prolonger", "t-ok"), non], robot: [b("accepter", "C'est un vrai joueur : accepter", "t-ok")] }[s];
  return h`<div class="zone"><h3>Accès ${pillDe(STATUTS, s)}</h3><p class="note">${detailAcces(p)}</p>${p.demande ? h`<p class="dit">« ${p.demande} »</p>` : ""}<div class="row">${l}</div></div>`;
}

/** Accepter, refuser, bloquer, ou changer la durée. o.direct : sans poser de question. -> vrai si c'est fait. */
async function decider(ids, quoi, o = {}) {
  const l = ids.map(i => profiles.find(p => p.id === i) || DEMANDES.find(d => d.id === i)).filter(Boolean); if (!l.length) return false;
  const noms = l.length > 1 ? pl(l.length, "joueur") : l[0].pseudo || "ce joueur", plus = l.length > 1, st = plus ? "" : l[0].role ? statut(l[0]) : l[0].statut;
  let r = { heures: o.heures || null, motif: null };
  if (!o.direct) {
    // une simple demande se refuse, ou se bloque pour de bon : pas de durée
    const avecDuree = V46() && (quoi === "accepter" || quoi === "duree" || quoi === "bloquer" && st !== "attente" && st !== "refuse"), avecMotif = V46() && (quoi === "bloquer" || quoi === "refuser");
    const q = { accepter: [st === "bloque" ? `Débloquer ${noms} ?` : st === "expire" ? `Prolonger ${noms} ?` : `Accepter ${noms} ?`, plus ? l.map(nomP).join(", ") : "", st === "bloque" ? "Débloquer" : "Accepter"], duree: [`Durée de l'accès de ${noms}`, "À la fin, son bot s'arrête et il peut te demander de continuer.", "Enregistrer"],
      refuser: [`Refuser ${noms} ?`, "Il pourra redemander dans 24 heures.", "Refuser"], bloquer: [`Bloquer ${noms} ?`, `${plus ? l.map(nomP).join(", ") + ". Leurs ordinateurs seront refusés" : "Son ordinateur sera refusé"}, même avec un autre pseudo. Un farm en cours s'arrête dans les 10 secondes.`, "Bloquer"] }[quoi];
    r = await boite({ titre: q[0], texte: q[1], ok: q[2], danger: quoi === "bloquer" || quoi === "refuser",
      corps: h`${avecDuree ? h`<label class="f" for="dc-d">${quoi === "bloquer" ? "Pendant" : "Accès pendant"}</label><select id="dc-d" class="w100 prem" data-chg="duree"><option value="">${quoi === "bloquer" ? "Pour de bon" : "Sans limite"}</option>${quoi === "bloquer" ? h`<option value="1">1 heure</option>` : ""}${DUREES.map(([v, t]) => h`<option value="${v}">${t}</option>`)}<option value="x">Autre durée...</option></select><input id="dc-j" type="number" min="1" max="3650" class="w100 hidden" placeholder="Nombre de jours" aria-label="Nombre de jours">` : ""}
        ${avecMotif ? h`<label class="f" for="dc-m">Raison (il la verra dans son bot)</label><input id="dc-m" class="w100 ${avecDuree ? "" : "prem"}" maxlength="200" placeholder="Facultatif" value="${quoi === "bloquer" && st === "bloque" ? l[0].motif : ""}">${quoi === "bloquer" ? h`<div class="row puces">${MOTIFS.map(m => h`<button type="button" class="puce" data-do="motif" data-v="${m}">${m}</button>`)}</div>` : ""}` : ""}<div class="err" id="dc-e"></div>`,
      lire: () => {
        const d = $("dc-d") ? $("dc-d").value : "", j = Number($("dc-j") && $("dc-j").value), m = $("dc-m") ? $("dc-m").value.trim() : "";
        if (d === "x" && !(Number.isInteger(j) && j >= 1 && j <= 3650)) { $("dc-e").textContent = "Écris un nombre de jours, entre 1 et 3650."; return undefined; }
        return { heures: d === "x" ? j * 24 : d ? Number(d) : null, motif: m || null };
      } });
    if (!r) return false;
  }
  const non = quoi === "bloquer" || quoi === "refuser", bien = { accepter: st === "bloque" ? "Débloqué" : "Accès ouvert", duree: "Durée enregistrée", refuser: "Demande refusée", bloquer: plus ? "Ordinateurs bloqués" : "Ordinateur bloqué" }[quoi];
  const fait = await faire(V46() ? sb.rpc("acces_decider", { p_ids: ids, p_decision: quoi === "duree" ? "accepter" : quoi, p_motif: r.motif, p_heures: r.heures }) : sb.from("profiles").update({ allowed: !non }).in("id", ids), bien);
  if (fait) { DEMANDES = DEMANDES.filter(d => !ids.includes(d.id)); DEM_CLE = null; await rafraichir(); }
  return fait;
}

// ---- demandes : le nombre à côté du menu, dans le titre de l'onglet, et la liste
async function chargerDemandes(doux) {
  if (!isAdm()) return;
  const avant = DEM_CLE === null ? null : new Set(DEMANDES.map(d => d.id));
  if (V46()) { const { data, error } = await sb.rpc("acces_demandes"); if (error) return; DEMANDES = Array.isArray(data) ? data : []; }
  else DEMANDES = profiles.filter(isPending).map(p => ({ id: p.id, pseudo: nomP(p), statut: "attente", quand: p.created_at, pc: p.pc_info, version: p.bot_version }));
  const n = DEMANDES.length, b = $("pend-badge"); if (b) { b.textContent = n || ""; b.classList.toggle("hidden", !n); } document.title = (n ? `(${n}) ` : "") + TITRE;
  const cle = JSON.stringify(DEMANDES); if (cle === DEM_CLE) return; DEM_CLE = cle;
  const neuf = doux && avant && DEMANDES.find(d => !avant.has(d.id)); if (neuf) { dire(`${neuf.pseudo} demande l'accès`); await loadProfiles(); }
  if (view === "access") { teteAcces(); if (ONGLET === "demandes") ongletDemandes(); }
}
function carteDemande(d) {
  const signaux = [d.nom_bloque && [`Même PC que ${d.nom_bloque}, qui est bloqué`, "p-bad"], d.carte_bloquee === true && ["Même carte mère qu'un ordinateur bloqué", "p-bad"], d.vient_d_un_bloque === true && ["S'est ouvert sur un ordinateur bloqué", "p-bad"], d.pc_connu === true && ["Ce PC avait déjà servi", "p-tq"], d.a_farme === true && ["A déjà farmé", "p-tq"]].filter(Boolean);
  const nature = { bloque: ["Bloqué, il t'écrit", "p-bad"], expire: ["Veut continuer", "p-warn"] }[d.statut];
  return h`<div class="card tg dem"><div class="row"><span class="avatar">${String(d.pseudo || "?").charAt(0).toUpperCase()}</span><div>${lien(d.id, d.pseudo)}<div class="note">${ago(d.quand)}</div></div>${nature ? pill(nature[0], nature[1]) : ""}<div class="sp"></div></div>
    ${d.demande ? h`<p class="dit">« ${d.demande} »</p>` : h`<p class="note">Il n'a pas laissé de message.</p>`}<div class="note">${[d.pc, d.gpu, d.ram ? `${d.ram} Go de mémoire` : "", d.ecran, d.version ? `version ${d.version}` : ""].filter(Boolean).join(" \u00b7 ")}</div>
    ${signaux.length ? h`<div class="row signaux">${signaux.map(([t, c]) => pill(t, c))}</div>` : ""}${d.statut === "bloque" && d.motif ? h`<div class="note">Bloqué pour : ${d.motif}</div>` : ""}
    <div class="row outils2">${V46() ? h`<select id="dd-${d.id}" aria-label="Durée de l'accès"><option value="">Sans limite</option>${DUREES.map(([v, t]) => h`<option value="${v}">${t}</option>`)}</select>` : ""}<button type="button" class="b g" data-do="demande-accepter" data-id="${d.id}">${d.statut === "bloque" ? "Débloquer" : d.statut === "expire" ? "Prolonger" : "Accepter"}</button>${d.statut === "attente" ? h`<button type="button" class="b" data-do="decider" data-id="${d.id}" data-v="refuser">Refuser</button><button type="button" class="b t-bad" data-do="decider" data-id="${d.id}" data-v="bloquer">Bloquer</button>` : ""}</div></div>`;
}
function ongletDemandes() {
  const att = DEMANDES.filter(d => d.statut === "attente").length;
  rendre($("ac-corps"), DEMANDES.length ? h`${att > 1 ? h`<div class="row outils"><span class="note">${att} nouveaux joueurs attendent ta réponse.</span><div class="sp"></div><button type="button" class="b t-ok" data-do="tout-autoriser">Tout accepter</button></div>` : ""}${DEMANDES.map(carteDemande)}`
    : vide(modeIns() === "libre" ? "Aucune demande. Les inscriptions sont libres : les nouveaux joueurs entrent sans te demander." : "Aucune demande pour l'instant."));
}

// ---- bloqués, refusés, accès terminés, robots
// (un joueur qui retrouve son compte change d'identifiant : la liste des joueurs est relue en même temps)
async function chargerOrdis() { const [{ data, error }] = await Promise.all([sb.rpc("acces_ordinateurs"), loadProfiles()]); ORDIS = error ? [] : data || []; if (view === "access") teteAcces(); }
const essaisDe = p => (ORDIS || []).filter(o => o.compte === p.id).reduce((a, o) => ({ n: a.n + (o.essais || 0), t: o.dernier_essai > a.t ? o.dernier_essai : a.t }), { n: 0, t: "" });
const boutonsOrdi = o => h`<button type="button" class="b" data-do="ordi" data-id="${o.id}" data-v="${o.bloque ? "debloquer" : "bloquer"}">${o.bloque ? "Débloquer" : "Bloquer"}</button>${o.bloque ? "" : h` <button type="button" class="b" data-do="ordi" data-id="${o.id}" data-v="oublier">Oublier</button>`}`;
async function ongletBloques() {
  if (!ORDIS) rendre($("ac-corps"), chargement);
  await chargerOrdis(); if (view !== "access" || ONGLET !== "bloques") return;
  const par = s => profiles.filter(p => statut(p) === s).sort((a, b) => (b.statut_le || "") > (a.statut_le || "") ? 1 : -1), orphelins = ORDIS.filter(o => o.bloque && !o.compte);
  const act = (p, v, t, c = "") => h`<button type="button" class="b ${c}" data-do="decider" data-id="${p.id}" data-v="${v}">${t}</button>`;
  const table = (titres, l, ligne) => h`<div class="tw"><table><thead><tr>${titres.map(t => h`<th>${t}</th>`)}<th></th></tr></thead><tbody>${l.map(ligne)}</tbody></table></div>`;
  const B = par("bloque"), R = par("refuse"), E = par("expire"), M = par("robot");
  rendre($("ac-corps"), h`<h3>Ordinateurs bloqués</h3>${B.length || orphelins.length ? h`${B.length ? table(["Joueur", "Raison", "Depuis", "Jusqu'à", "A essayé de revenir"], B, p => { const e = essaisDe(p); return h`<tr><td>${lien(p.id, nomP(p))}</td><td>${p.motif || h`<span class="note">Aucune</span>`}</td><td class="note nw">${p.statut_le ? jour(p.statut_le) : "\u2013"}</td><td class="nw">${p.bloque_fin ? quand(p.bloque_fin) : "Pour de bon"}</td><td class="nw">${e.n ? h`<span class="t-warn">${e.n} fois</span> <span class="note">${ago(e.t)}</span>` : h`<span class="note">Non</span>`}</td><td class="r nw">${act(p, "accepter", "Débloquer", "t-ok")} ${act(p, "bloquer", "Modifier")}</td></tr>`; }) : ""}
      ${orphelins.length ? h`<p class="note fsec">Comptes supprimés, ordinateurs toujours bloqués :</p>${table(["Ordinateur", "Raison", "Dernier passage"], orphelins, o => h`<tr><td><b>${o.nom || "PC sans nom"}</b></td><td>${o.motif || h`<span class="note">Aucune</span>`}</td><td class="note nw">${ago(o.vu_le)}</td><td class="r nw">${boutonsOrdi(o)}</td></tr>`)}` : ""}` : vide("Personne n'est bloqué.")}
    ${R.length ? h`<h3>Demandes refusées</h3>${table(["Joueur", "Raison", "Depuis"], R, p => h`<tr><td>${lien(p.id, nomP(p))}</td><td>${p.motif || h`<span class="note">Aucune</span>`}</td><td class="note nw">${p.statut_le ? jour(p.statut_le) : "\u2013"}</td><td class="r nw">${act(p, "accepter", "Accepter", "t-ok")} ${act(p, "bloquer", "Bloquer", "t-bad")}</td></tr>`)}` : ""}
    ${E.length ? h`<h3>Accès terminés</h3>${table(["Joueur", "Terminé", "Vu"], E, p => h`<tr><td>${lien(p.id, nomP(p))}</td><td class="nw">${p.acces_fin ? quand(p.acces_fin) : "\u2013"}</td><td class="note nw">${ago(p.last_seen)}</td><td class="r nw">${act(p, "accepter", "Prolonger", "t-ok")}</td></tr>`)}` : ""}
    ${M.length ? h`<h3>Robots écartés</h3><p class="note">Un antivirus ouvre parfois le bot dans une machine d'essai pour l'analyser. Ce ne sont pas des joueurs : ils n'ont aucun accès, et disparaissent au bout de 3 jours.</p>${table(["Nom", "Machine", "Vu"], M, p => h`<tr><td>${lien(p.id, nomP(p))}</td><td class="note">${(p.sys_info && [p.sys_info.gpu, p.sys_info.ram_go ? p.sys_info.ram_go + " Go" : ""].filter(Boolean).join(", ")) || "\u2013"}</td><td class="note nw">${ago(p.last_seen)}</td><td class="r nw">${act(p, "accepter", "C'est un joueur")}</td></tr>`)}` : ""}`);
}

// ---- invitations
const codeJoli = c => String(c || "").replace(/(.{4})(?=.)/g, "$1-");
const messageInvitation = i => `${nomP(me)} t'invite sur Bot Reckless.\n\n1) Ouvre ce lien : ${ADRESSE}#invitation=${i.code}\n2) Télécharge le bot et choisis ton pseudo.\n3) Clique sur « J'ai un code d'invitation » et colle : ${codeJoli(i.code)}`;
async function chargerInvitations() {
  const { data, error } = await sb.rpc("invitations"); INVITS = data || []; if (view !== "access" || ONGLET !== "invitations") return;
  const el = $("iv-liste"); if (!el) return ongletInvitations();
  rendre(el, error ? vide(error.message) : INVITS.length ? h`${INVITS.map(i => h`<div class="card tg ${i.ouverte ? "" : "vieux"}"><div class="row"><span class="code">${codeJoli(i.code)}</span>${i.note ? h`<b>${i.note}</b>` : ""}${i.ouverte ? pill("Ouverte", "p-ok") : pill(i.ferme ? "Fermée" : i.places && i.utilisees >= i.places ? "Utilisée" : "Expirée", "p-mut")}<div class="sp"></div>${i.ouverte ? h`<button type="button" class="b" data-do="inv-copier" data-id="${i.id}">${ico("copier")}Copier</button><button type="button" class="b" data-do="inv-fermer" data-id="${i.id}">Fermer</button>` : ""}</div>
    <div class="note">${[i.places ? `${nf(i.utilisees)} sur ${pl(i.places, "place")}` : pl(i.utilisees, "entrée"), i.expire_le ? (i.ouverte ? `valable ${jusqua(i.expire_le)}` : "") : "sans date de fin", i.acces_jours ? `accès de ${pl(i.acces_jours, "jour")}` : "accès sans limite", `créée ${quand(i.cree_le)}`].filter(Boolean).join(" \u00b7 ")}</div>${(i.joueurs || []).length ? h`<div>Entré${i.joueurs.length > 1 ? "s" : ""} avec : ${i.joueurs.join(", ")}</div>` : ""}</div>`)}` : vide("Aucune invitation pour l'instant."));
}
function ongletInvitations() {
  const choix = (id, t, l, v) => h`<div><label class="f" for="${id}">${t}</label><select id="${id}" class="w100">${l.map(([a, b]) => h`<option value="${a}" ${a === v ? h`selected` : ""}>${b}</option>`)}</select></div>`;
  const tot = REL && cmpv(REL.version, "4.6") < 0;                                  // le bot que ses amis téléchargent ne connaît pas encore les codes
  rendre($("ac-corps"), h`${tot ? h`<div class="alerte warn">${ico("alerte")}<div class="tx"><b>Publie d'abord la version 4.6 du bot</b><span>La version publiée (${REL.version}) n'a pas encore la case « code d'invitation » : ton ami ne pourrait pas s'en servir.</span></div></div>` : ""}<div class="zone"><h3>Inviter quelqu'un</h3><p class="note">Avec un code, il entre tout de suite, même si les inscriptions sont sur validation ou fermées.</p>
    <div class="formu"><div><label class="f" for="iv-note">Pour qui ? (visible par toi seul)</label><input id="iv-note" class="w100" maxlength="60" placeholder="Ex : Léo, le frère de José"></div>${choix("iv-places", "Combien de personnes", [["1", "1 personne"], ["2", "2 personnes"], ["5", "5 personnes"], ["10", "10 personnes"], ["25", "25 personnes"]], "1")}${choix("iv-jours", "Le code marche pendant", [["1", "24 heures"], ["7", "7 jours"], ["30", "30 jours"], ["", "Toujours"]], "7")}${choix("iv-acces", "Leur accès au bot dure", [["", "Sans limite"], ["1", "24 heures"], ["3", "3 jours"], ["7", "7 jours"], ["30", "30 jours"]], "")}</div>
    <div class="actions"><button type="button" class="b g" data-do="inv-creer">Créer l'invitation</button></div></div><div id="iv-liste">${INVITS ? "" : chargement}</div>`);
  chargerInvitations();
}
async function creerInvitation() {
  const n = id => $(id).value ? Number($(id).value) : null;
  const { data, error } = await sb.rpc("invitation_creer", { p_note: $("iv-note").value.trim(), p_places: n("iv-places"), p_jours: n("iv-jours"), p_acces_jours: n("iv-acces") });
  if (error || !data) return dire(error ? error.message : "Invitation impossible", true);
  $("iv-note").value = ""; chargerInvitations();
  if (await boite({ titre: "Invitation prête", texte: "Copie le message et envoie-le à ton ami. Celui qui a ce code peut entrer : ne le mets pas dans un salon public.", corps: h`<p class="code grand">${codeJoli(data.code)}</p>`, ok: "Copier le message" })) copier(messageInvitation(data), "Invitation copiée, colle-la à ton ami");
}

// ---- ordinateurs, historique
async function chargerOrdinateurs() {
  if (!ORDIS || !$("ac-ordis")) rendre($("ac-corps"), chargement);
  await chargerOrdis(); if (view !== "access" || ONGLET !== "ordinateurs") return;
  rendre($("ac-corps"), h`<div id="ac-ordis"><p class="note">Un ordinateur, un compte. Si un joueur change de pseudo ou efface le bot, son ordinateur est reconnu et il retrouve son compte, avec son blocage s'il en a un.</p>${ORDIS.length ? h`<div class="tw"><table><thead><tr><th>Ordinateur</th><th>Joueur</th><th>État</th><th>Premier passage</th><th>Dernier passage</th><th></th></tr></thead><tbody>${ORDIS.map(o => h`<tr><td><b>${o.nom || "PC sans nom"}</b>${o.cle ? h` <span class="t-tq" data-tip="Ce PC a sa clé secrète : personne ne peut se faire passer pour lui">${ico("prive")}</span>` : ""}</td><td>${o.compte ? lien(o.compte, o.pseudo || "?") : h`<span class="note">Compte supprimé</span>`}</td><td>${o.bloque ? h`${pill("Bloqué", "p-bad")}${o.fin ? h`<div class="note nw">${jusqua(o.fin)}</div>` : ""}` : o.compte ? pillDe(STATUTS, o.statut) : pill("Libre", "p-mut")}</td><td class="note nw">${jour(o.cree_le)}</td><td class="note nw">${ago(o.vu_le)}</td><td class="r nw">${o.compte ? h`<button type="button" class="b" data-do="modifier" data-id="${o.compte}">Modifier</button>` : boutonsOrdi(o)}</td></tr>`)}</tbody></table></div>` : vide("Aucun ordinateur pour l'instant.")}</div>`);
}
async function ongletHistorique() {
  rendre($("ac-corps"), chargement);
  const { data, error } = await sb.from("admin_log").select("*").in("action", ["inscription", "demande", "autorise", "refuse", "bloque", "expire", "attente", "invitation", "ordinateur", "inscriptions", "suppression"]).order("ts", { ascending: false }).limit(150); if (view !== "access" || ONGLET !== "historique") return;
  rendre($("ac-corps"), (data || []).length ? h`<div class="tw"><table><thead><tr><th>Date</th><th>Par</th><th>Action</th><th>Joueur</th><th>Détail</th></tr></thead><tbody>${data.map(ligneLog)}</tbody></table></div>` : vide(error ? error.message : "Rien pour l'instant."));
}
const ONGLETS = { demandes: ["Demandes", ongletDemandes], bloques: ["Bloqués", ongletBloques], invitations: ["Invitations", ongletInvitations], ordinateurs: ["Ordinateurs", chargerOrdinateurs], historique: ["Historique", ongletHistorique] };

function teteAcces() {
  const nb = s => profiles.filter(p => statut(p) === s).length, ok = profiles.filter(p => p.allowed), lim = ok.filter(p => p.acces_fin).length, n = { demandes: DEMANDES.length, bloques: nb("bloque") };
  rendre($("ac-tete"), h`<div class="kpis">${kpi("À traiter", DEMANDES.length, DEMANDES.length ? "ils attendent ta réponse" : "personne n'attend", DEMANDES.length ? "warn" : "")}${kpi("Joueurs autorisés", ok.length, lim ? `dont ${lim} avec une date de fin` : "tous sans limite")}${kpi("Bloqués", nb("bloque"), nb("refuse") ? `et ${pl(nb("refuse"), "refusé")}` : "")}${kpi("Accès terminés", nb("expire"))}${kpi("Robots écartés", nb("robot"), "antivirus, effacés en 3 jours")}</div>`);
  rendre($("ac-onglets"), h`<div class="seg">${Object.entries(ONGLETS).map(([k, [t]]) => h`<button type="button" class="${k === ONGLET ? "on" : ""}" data-do="acces-onglet" data-v="${k}">${t}${n[k] ? " " + n[k] : ""}</button>`)}</div>`);
}
function rendreAcces() {
  if (!$("ac-corps")) rendre($("v-access"), h`<div id="ac-tete"></div><div class="card mb"><h3>Nouveaux joueurs</h3>${choixInscriptions()}</div><div class="card"><div id="ac-onglets" class="outils chips"></div><div id="ac-corps"></div></div>`);
  teteAcces();
}
async function loadAcces() {
  if (!V46()) return rendre($("v-access"), h`<div class="card">${vide("Cette page s'ouvrira dès que la base de données sera à jour.")}</div>`);
  if ($("ac-corps")) { const c = document.querySelector("#v-access .choix"); if (c) rendre(c.parentNode, h`<h3>Nouveaux joueurs</h3>${choixInscriptions()}`); }
  rendreAcces(); await Promise.all([chargerDemandes(), loadProfiles(), REL ? null : loadRelease()]); if (view === "access") { teteAcces(); ONGLETS[ONGLET][1](); }
}
async function changerVersionMin() {
  const v = $("vmin").value.trim(); if (v && !/^\d{1,3}(\.\d{1,3}){1,3}$/.test(v)) return dire("Numéro de version invalide. Exemple : 4.6", true);
  const vieux = v ? profiles.filter(p => p.allowed && p.role !== "admin" && active7(p) && cmpv(p.bot_version, v) < 0) : [];
  if (vieux.length && !await boite({ titre: `Refuser les versions avant la ${v} ?`, texte: `${vieux.map(p => `${nomP(p)} (${p.bot_version || "?"})`).join(", ")} ${vieux.length > 1 ? "devront" : "devra"} installer la mise à jour pour continuer.`, ok: "Refuser", danger: true })) return;
  if (await faire(sb.from("app_settings").update({ version_min: v || null, updated_at: new Date().toISOString() }).eq("id", 1), v ? `Version minimale : ${v}` : "Toutes les versions sont acceptées")) loadSettings();
}

// ---- le joueur voit où en est son accès, et peut écrire à l'admin
function carteMonAcces() {
  const s = statut(me); if (s === "actif" && !me.acces_fin) return "";
  const [c, i, t, d] = { actif: ["", "attente", "Ton accès a une date de fin", `Tu peux utiliser le bot ${me.acces_fin ? jusqua(me.acces_fin) : ""}.`], attente: ["warn", "attente", "En attente de l'admin", "Ta demande est partie. Le bot se débloquera tout seul dès qu'il l'accepte."], refuse: ["bad", "bloque", "Demande refusée", me.motif ? `Raison : ${me.motif}` : "L'admin n'a pas accepté ta demande."],
    bloque: ["bad", "bloque", me.bloque_fin ? `Bloqué ${jusqua(me.bloque_fin)}` : "Ton ordinateur est bloqué", (me.motif ? `Raison : ${me.motif}. ` : "") + "Un autre pseudo n'y changera rien."], expire: ["warn", "attente", "Ton accès est terminé", "Demande à l'admin de le prolonger : tes chiffres sont gardés."], robot: ["warn", "attente", "En attente de l'admin", "Écris-lui un mot pour qu'il voie ta demande."] }[s];
  return h`<div class="alerte ${c} mb">${ico(i)}<div class="tx"><b>${t}</b><span>${d}</span></div>${V46() && s !== "actif" ? h`<button type="button" class="b" data-do="ecrire-admin">${ico("message")}Écrire à l'admin</button>` : ""}</div>`;
}
async function ecrireAdmin() {
  const m = await boite({ titre: "Écrire à l'admin", texte: "Dis-lui qui tu es, ou ce que tu veux.", champ: "", maxi: 300, ok: "Envoyer" }); if (!m || !m.trim()) return;
  const { data, error } = await sb.rpc("demander_acces", { p_message: m.trim() }); if (error) return dire(error.message, true);
  if (data && data.erreur) return dire(data.erreur, true);
  dire("Message envoyé à l'admin"); await loadProfiles(); loadDash();
}

// ---- pages ouvertes par un lien, sans compte : répondre à une demande depuis Discord, et accueil d'un invité
let JETON = "";
const pagePublique = x => { rendre($("v-public"), h`<img class="logo" src="embleme.png" width="96" height="96" alt="Emblème de la tribu Nerakha">${x}`); $("v-public").classList.remove("hidden"); };
const lienMort = h`<h1>Lien expiré</h1><p>Ce lien n'est plus valable. Ouvre le panel depuis ton bot (bouton « Panel en ligne »), page Accès.</p>`;
function dessinerDemande(d) {
  if (!d || !d.valable) return pagePublique(lienMort);
  const fini = d.fait || !["attente", "bloque", "expire"].includes(d.statut);
  pagePublique(h`<h1>${d.pseudo}</h1><p>${{ bloque: "est bloqué et t'écrit.", expire: "demande à prolonger son accès." }[fini ? "" : d.statut] || (fini ? pillDe(STATUTS, d.statut) : "demande l'accès au bot.")}</p>${d.demande ? h`<p class="dit">« ${d.demande} »</p>` : ""}<p class="note">${[d.pc, d.gpu, `inscrit ${quand(d.inscrit_le)}`].filter(Boolean).join(" \u00b7 ")}</p>
    ${fini ? h`<p><b>${{ actif: "Il peut utiliser le bot. Le sien se débloque tout seul en quelques secondes.", refuse: "Sa demande est refusée.", bloque: "Son ordinateur reste bloqué.", expire: "Son accès reste terminé." }[d.statut] || "C'est noté."}</b></p><p class="note">Pour changer d'avis, ouvre le panel depuis ton bot, page Accès.</p>`
      : h`<div class="gros2"><button type="button" class="b g grand" data-do="pub-repondre" data-v="accepter">${d.statut === "bloque" ? "Débloquer" : d.statut === "expire" ? "Prolonger" : "Accepter"}</button><button type="button" class="b grand" data-do="pub-repondre" data-v="refuser">${d.statut === "attente" ? "Refuser" : "Non"}</button></div>${d.statut === "attente" ? h`<input id="pub-m" class="w100" maxlength="200" placeholder="Raison du refus (facultatif, il la verra)" aria-label="Raison du refus">` : ""}<div class="err" id="pub-e"></div>`}`);
}
async function pageDemande(jeton) {
  JETON = jeton; pagePublique(chargement); const { data, error } = await sb.rpc("lien_voir", { p_jeton: jeton });
  if (error) return pagePublique(h`<h1>Serveur injoignable</h1><p>Réessaie dans un instant.</p>`);
  dessinerDemande(data);
}
async function repondreDepuisDiscord(v) {
  const m = $("pub-m") ? $("pub-m").value.trim() : ""; document.querySelectorAll("#v-public button").forEach(b => { b.disabled = true; });
  const { data, error } = await sb.rpc("lien_repondre", { p_jeton: JETON, p_reponse: v, p_motif: v === "refuser" && m ? m : null });
  if (error) { document.querySelectorAll("#v-public button").forEach(b => { b.disabled = false; }); $("pub-e").textContent = error.message; return; }
  history.replaceState(null, "", location.pathname); dessinerDemande(data);                            // lien utilisé : il ne reste pas dans l'adresse
}
async function pageInvitation(code) {
  pagePublique(chargement); const [{ data: d, error }] = await Promise.all([sb.rpc("invitation_voir", { p_code: code }), loadRelease()]);
  if (error) return pagePublique(h`<h1>Serveur injoignable</h1><p>Réessaie dans un instant.</p>`);
  if (!d || !d.valable) return pagePublique(h`<h1>Invitation expirée</h1><p>Ce code ne marche plus : il a déjà servi, ou il est trop vieux. Demandes-en un autre à celui qui te l'a donné.</p>`);
  const c = codeJoli(code.toUpperCase().replace(/[^A-Z0-9]/g, "")), u = lienSur(REL && (REL.download_url || REL.url));
  pagePublique(h`<h1>${d.par || "Un ami"} t'invite</h1><p>Bot Reckless farme à ta place sur le serveur : orpaillage, récolte, plantation.</p>
    <ol class="etapes"><li><b>Télécharge le bot</b> (pour Windows).${u ? h`<br><a class="b g" href="${u}" target="_blank" rel="noopener noreferrer">${ico("telecharger")}Télécharger${REL ? ` la version ${REL.version}` : ""}</a>` : ""}</li><li><b>Ouvre-le</b> et choisis ton pseudo. Si Windows affiche un écran bleu : Informations complémentaires, puis Exécuter quand même.</li><li>Clique sur <b>« J'ai un code d'invitation »</b> et colle ce code :<br><span class="code grand">${c}</span><br><button type="button" class="b" data-do="pub-copier" data-v="${c}">${ico("copier")}Copier le code</button></li></ol>
    <p class="note">${[d.expire_le ? `Valable ${jusqua(d.expire_le)}.` : "", d.acces_jours ? `Accès de ${pl(d.acces_jours, "jour")}.` : ""].filter(Boolean).join(" ")}</p>`);
}
addEventListener("hashchange", () => { if (/^#(demande|invitation)=/.test(location.hash)) location.reload(); });

// ------------------------------------------------------------------ historique, journal
function details(d) {
  const nom = { qte: "QTE", n: "n°", duree: "durée", eau: "eau", type: "type", raison: "raison", cycles: "cycles", rates: "ratés", v: "version", retard: "retard du cercle", vit: "vitesse du cercle", message: "message", mode: "mode", or: "or", commande: "ordre", resultat: "résultat", faim: "faim", soif: "soif", besoin: "jauge", avant: "avant", apres: "après" };
  return Object.entries(d || {}).map(([a, b]) => {
    if (a === "types" || a === "fails") return (a === "types" ? "joués : " : "ratés : ") + Object.entries(b || {}).map(([k, n]) => `${nomQte(k)} ${n}`).join(", ");
    if (a === "type") b = nomQte(b); if (a === "retard") b += " ms"; if (a === "vit") b += " °/s"; if (["faim", "soif", "avant", "apres"].includes(a)) b += " %"; if (a === "eau" && !/%/.test(b)) b += " %";
    return `${de(nom, a, a)} : ${typeof b === "object" ? JSON.stringify(b) : b}`;
  }).join(" \u00b7 ");
}
const ligneEv = (e, nom) => h`<tr><td class="note nw">${fmt(e.ts)}</td>${nom ? h`<td>${isAdm() ? lien(e.user_id, pname(e.user_id)) : pname(e.user_id)}</td>` : ""}<td>${pillDe(KIND, e.kind)}</td><td>${nomAct(e.activity)}</td><td class="note">${details(e.data)}</td></tr>`;
async function loadHistory() {
  let q = sb.from("events").select("*").order("ts", { ascending: false }).limit(300);
  if ($("h-user").value) q = q.eq("user_id", $("h-user").value);
  if ($("h-kind").value) q = q.eq("kind", $("h-kind").value);
  if ($("h-day").value) { const d = new Date($("h-day").value + "T00:00:00"); q = q.gte("ts", d.toISOString()).lt("ts", new Date(+d + 86400000).toISOString()); }
  const { data, error } = await q;
  rendre($("htab"), (data || []).length ? h`${data.map(e => ligneEv(e, true))}` : h`<tr><td colspan="5" class="vide">${error ? error.message : "Rien pour ce filtre."}</td></tr>`);
}
const ligneLog = l => h`<tr><td class="note nw">${fmt(l.ts)}</td><td>${!l.admin_id ? h`<span class="note">Automatique</span>` : pname(l.admin_id)}</td><td>${pillDe(LACT, l.action)}</td><td>${l.target_id ? lien(l.target_id, pname(l.target_id)) : "\u2013"}</td><td class="note">${l.detail}</td></tr>`;
async function loadLog() {
  let q = sb.from("admin_log").select("*").order("ts", { ascending: false }).limit(300); if ($("lg-act").value) q = q.eq("action", $("lg-act").value);
  const { data, error } = await q;
  rendre($("lgtab"), (data || []).length ? h`${data.map(ligneLog)}` : h`<tr><td colspan="5" class="vide">${error ? error.message : "Rien pour l'instant."}</td></tr>`);
}

// ------------------------------------------------------------------ rapports
async function loadReports() {
  let q = sb.from("qte_reports").select("id,user_id,ts,kind,qte_type,activity,bot_version,message,status,images").order("ts", { ascending: false }).limit(100);
  for (const [id, c] of [["rp-user", "user_id"], ["rp-kind", "kind"], ["rp-status", "status"]]) if ($(id).value) q = q.eq(c, $(id).value);
  const { data, error } = await q; if (error) return rendre($("rp-list"), vide(error.message));
  rendre($("rp-list"), (data || []).length ? h`${data.map(r => { const n = (r.images || []).length;
    return h`<div class="card tg"><div class="row">${pillDe(RKIND, r.kind)}<b>${pname(r.user_id)}</b><span class="note">${[fmt(r.ts), nomAct(r.activity), nomQte(r.qte_type), "version " + (r.bot_version || "?"), n ? pl(n, "image") : ""].filter(Boolean).join(" \u00b7 ")}</span><div class="sp"></div>${isAdm() ? pillDe(RSTAT, r.status) : ""}<button type="button" class="b" data-do="rapport" data-id="${r.id}">Ouvrir</button></div>
      ${r.message ? h`<div class="note">${r.kind === "diagnostic" ? (String(r.message).match(/PROBLEME[^|]*/g) || ["Tout est bon"]).join(" \u00b7 ").replaceAll("PROBLEME ", "") : r.message}</div>` : ""}</div>`; })}` : vide("Aucun rapport pour ce filtre."));
}
async function refreshBadge() {
  if (!isAdm()) return; const { count } = await sb.from("qte_reports").select("id", { count: "exact", head: true }).eq("status", "nouveau");
  const b = $("rep-badge"); if (b) { b.textContent = count || ""; b.classList.toggle("hidden", !count); }
}
let RAP = null;
async function openReport(id) {
  ouvrirFiche(h`<div class="card">${chargement}</div>`);
  const { data: r, error } = await sb.from("qte_reports").select("*").eq("id", id).single(); if (error || !r) return ouvrirFiche(h`<div class="card">${vide(error ? error.message : "Rapport introuvable.")}<div class="actions"><button type="button" class="b" data-do="fermer">Fermer</button></div></div>`);
  let im = []; if ((r.images || []).length) { const { data: u } = await sb.storage.from("qte-reports").createSignedUrls(r.images, 3600); im = (u || []).map((x, i) => ({ u: imageSure(x.signedUrl), e: /ecran\.jpg$/.test(r.images[i]) })).filter(x => x.u); }
  const adm = isAdm(), qte = im.filter(x => !x.e), ecran = im.find(x => x.e); RAP = r;
  ouvrirFiche(h`<div class="card"><div class="row"><h2>Rapport n° ${r.id}</h2>${pillDe(RKIND, r.kind)}<div class="sp"></div>${adm ? h`<select id="rs-st" data-chg="rapport" aria-label="État">${Object.entries(RSTAT).map(([k, [t]]) => h`<option value="${k}">${t}</option>`)}</select><button type="button" class="b" data-do="copier-rapport">${ico("copier")}Copier pour Claude</button>` : ""}<button type="button" class="ico" data-do="fermer" aria-label="Fermer">${ico("fermer")}</button></div>
    <dl class="kv fsec"><dt>Joueur</dt><dd>${adm ? lien(r.user_id, pname(r.user_id)) : pname(r.user_id)}</dd><dt>Date</dt><dd>${fmt(r.ts)}</dd><dt>Activité</dt><dd>${[nomAct(r.activity), nomQte(r.qte_type)].filter(Boolean).join(" \u00b7 ") || "\u2013"}</dd><dt>Version et PC</dt><dd>${r.bot_version || "?"} \u00b7 ${r.pc_info || "?"}</dd><dt>Message</dt><dd>${r.kind === "diagnostic" ? lignesDiag(r.message) : r.message || "\u2013"}</dd>${adm ? h`<dt>Réglages</dt><dd class="mono">${JSON.stringify(r.config || {})}</dd>` : ""}</dl>
    ${adm ? h`<div class="row fsec"><input id="rs-note" class="flex1" maxlength="500" placeholder="Note : ce qui a été corrigé, dans quelle version" value="${r.note}"><button type="button" class="b g" data-do="enregistrer-rapport">Enregistrer</button></div>` : ""}
    ${qte.length ? h`<div class="fsec"><h3>Le QTE, image par image</h3><div class="images">${qte.map((x, i) => h`<a href="${x.u}" target="_blank" rel="noopener noreferrer"><img src="${x.u}" alt="Image ${i + 1}" loading="lazy"></a>`)}</div></div>` : ""}
    ${ecran ? h`<div class="fsec"><h3>L'écran du jeu</h3><a href="${ecran.u}" target="_blank" rel="noopener noreferrer"><img class="plein" src="${ecran.u}" alt="Écran du jeu"></a></div>` : ""}
    <div class="fsec"><h3>Journal du bot</h3><pre>${r.log_tail || "Vide"}</pre></div></div>`);
  if (adm) { $("rs-st").value = de(RSTAT, r.status) ? r.status : "nouveau"; if (r.status === "nouveau") { $("rs-st").value = "vu"; saveReport(); } }
}
async function saveReport(bien) { if (RAP && await faire(sb.from("qte_reports").update({ status: $("rs-st").value, note: $("rs-note").value.trim() || null }).eq("id", RAP.id), bien)) { refreshBadge(); if (view === "reports") loadReports(); } }

// ------------------------------------------------------------------ fiche d'un joueur
async function openFiche(uid) {
  const p = profiles.find(x => x.id === uid) || (uid === me.id ? me : null); if (!p) return;
  ouvrirFiche(h`<div class="card">${chargement}</div>`);
  const [S, ev, er, jo] = await Promise.all([stats(30, uid), sb.from("events").select("*").eq("user_id", uid).order("ts", { ascending: false }).limit(15).then(r => r.data || []), sb.from("events").select("*").eq("user_id", uid).eq("kind", "error").order("ts", { ascending: false }).limit(8).then(r => r.data || []), isAdm() ? sb.from("admin_log").select("*").eq("target_id", uid).order("ts", { ascending: false }).limit(12).then(r => r.data || []) : []]);
  const T = S ? S.totals : {}, r = rateOf(T.qte, T.fails), U = (S && (S.users || [])[0]) || {};
  ouvrirFiche(h`<div class="card"><div class="row"><h2>${nomP(p)}</h2>${etatBot(p)}${p.role === "admin" ? pill("Admin", "p-gold") : ""}<div class="sp"></div>${isAdm() ? h`<button type="button" class="b" data-do="modifier" data-id="${p.id}">Modifier</button>${btnAcces(p)}<button type="button" class="b" data-do="rapports-de" data-id="${p.id}">Ses rapports</button>` : ""}<button type="button" class="ico" data-do="fermer" aria-label="Fermer">${ico("fermer")}</button></div>
    <div class="fgrid">${[[nf(T.sessions), "sessions en 30 jours"], [dur(T.farm_s), "temps de farm"], [nf(T.cycles), "cycles"], [r === null ? "\u2013" : pct(r), "QTE réussis"], [nf(orDe(T)), T.or === undefined ? "or estimé" : "or trouvé"], [nf(T.fills), "seaux remplis"]].map(([v, t]) => h`<div><b>${v}</b><span>${t}</span></div>`)}</div>
    <div class="fsec"><h3>Cycles par jour</h3>${vbars(fillDays(S && S.days, 30), "cycles")}</div>
    <div class="grid g2"><div class="fsec"><h3>Compte et PC</h3><dl class="kv"><dt>Accès</dt><dd>${statut(p) === "actif" ? finAcces(p) || "Sans limite" : h`${pillDe(STATUTS, statut(p))} ${detailAcces(p)}`}</dd>${p.demande ? h`<dt>Son message</dt><dd>${p.demande}</dd>` : ""}<dt>Inscrit le</dt><dd>${p.created_at ? jour(p.created_at) : "\u2013"}</dd><dt>Dernière activité</dt><dd>${ago(p.last_seen)}</dd><dt>Version du bot</dt><dd>${p.bot_version || "\u2013"}</dd><dt>PC et écran</dt><dd>${p.pc_info || "\u2013"}</dd><dt>Cercle</dt><dd>${U.retard != null ? `retard ${U.retard} ms` : "\u2013"}${U.vit != null ? `, vitesse ${U.vit} °/s` : ""}</dd></dl></div>
      <div class="fsec"><h3>QTE ratés par type</h3>${hbars(triees(S && S.fail_types).map(([k, v]) => ({ l: nomQte(k), v })), "Aucun QTE raté.")}<h3>Cycles par activité</h3>${hbars(triees(S && S.acts).map(([k, v]) => ({ l: nomAct(k), v })))}</div></div>
    ${jo.length ? h`<div class="fsec"><h3>Historique de son compte</h3><div class="tw"><table><tbody>${jo.map(l => h`<tr><td class="note nw">${fmt(l.ts)}</td><td>${pillDe(LACT, l.action)}</td><td class="note">${l.detail}</td><td class="note nw">${l.admin_id ? pname(l.admin_id) : "Automatique"}</td></tr>`)}</tbody></table></div></div>` : ""}
    <div class="fsec"><h3>Dernières erreurs</h3>${er.length ? h`<div class="tw"><table><tbody>${er.map(e => h`<tr><td class="note nw">${fmt(e.ts)}</td><td>${(e.data && e.data.message) || ""}</td></tr>`)}</tbody></table></div>` : h`<p class="note">Aucune erreur.</p>`}</div>
    <div class="fsec"><h3>Derniers événements</h3><div class="tw"><table><tbody>${ev.length ? ev.map(e => ligneEv(e, false)) : h`<tr><td class="note">Rien.</td></tr>`}</tbody></table></div></div></div>`);
}

// ------------------------------------------------------------------ télégrammes
let TG = [];
const prixTxt = p => p === null || p === undefined ? "" : String(p).replace(".", ",") + " $";
async function loadTelegrams() {
  const { data, error } = await sb.rpc("telegrams_list"); if (error) return rendre($("tg-list"), vide(error.message));
  TG = data || []; const s = $("tg-fcat"), avant = s.value;
  rendre(s, h`<option value="">Toutes catégories</option>${[...new Set(TG.map(t => t.categorie).filter(Boolean))].sort().map(c => h`<option value="${c}">${c}</option>`)}`); s.value = avant; if (s.selectedIndex < 0) s.value = ""; applyTg();
}
function applyTg() {
  const q = $("tg-search").value.toLowerCase().trim(), cat = $("tg-fcat").value, tri = $("tg-sort").value, arch = $("tg-arch").checked;
  const l = TG.filter(t => (arch || !t.archived) && (!cat || t.categorie === cat) && (!q || [t.numero, t.prenom, t.nom, t.fonction, t.note, t.my_note, t.categorie, t.lieu, t.type].filter(Boolean).join(" ").toLowerCase().includes(q)));
  const prix = s => (a, b) => a.prix == null ? (b.prix == null ? 0 : 1) : b.prix == null ? -1 : s * (a.prix - b.prix);
  const f = { num: (a, b) => String(a.numero).localeCompare(String(b.numero), undefined, { numeric: true }), pop: (a, b) => (b.pin_count || 0) - (a.pin_count || 0), prix_asc: prix(1), prix_desc: prix(-1), recent: (a, b) => (b.created_at || "").localeCompare(a.created_at || "") }[tri];
  l.sort((a, b) => !!b.is_pinned - !!a.is_pinned || f(a, b)); $("tg-count").textContent = pl(l.length, "contact");
  rendre($("tg-list"), l.length ? h`${l.map(tgRow)}` : vide(TG.length ? "Aucun contact ne correspond." : "Le carnet est vide. Ajoute le premier contact."));
}
function tgRow(t) {
  const nom = [t.prenom, t.nom].filter(Boolean).join(" "), b = (d, i, titre, on) => h`<button type="button" class="ico ${on ? "on" : ""}" data-do="${d}" data-id="${t.id}" title="${titre}" aria-label="${titre}">${ico(i)}</button>`;
  return h`<div class="card tg ${t.archived ? "vieux" : ""}"><div class="row"><span class="no">#${t.numero}</span><b>${nom || t.fonction}</b>${t.prix != null ? h`<span class="prix">${prixTxt(t.prix)}</span>` : ""}<div class="sp"></div><div class="actionsT">${b("tg-favori", "etoile", t.is_pinned ? "Retirer des favoris" : "Ajouter aux favoris", t.is_pinned)}${b("tg-copier", "copier", "Copier le numéro")}${b("tg-partager", "partager", "Copier la fiche")}${b("tg-note", "note", "Ma note privée")}${t.prix != null ? b("tg-prix", "prix", "Historique des prix") : ""}${t.is_mine ? h`${b("tg-modifier", "modifier", "Modifier")}${b("tg-public", t.is_public ? "prive" : "public", t.is_public ? "Rendre privé" : "Rendre public")}${b("tg-archiver", t.archived ? "desarchiver" : "archiver", t.archived ? "Désarchiver" : "Archiver")}${b("tg-supprimer", "poubelle", "Supprimer")}` : ""}</div></div>
    <div class="note">${[...new Set([nom ? t.fonction : "", t.categorie, t.type, t.lieu].filter(Boolean))].join(" \u00b7 ")}</div>${t.note ? h`<div>${t.note}</div>` : ""}${t.my_note ? h`<div class="t-tq">${ico("note")} ${t.my_note}</div>` : ""}
    <div class="note">${t.is_public ? (t.is_mine ? "Public" : `Public, ajouté par ${t.owner_pseudo || "?"}`) : "Privé"}${t.pin_count ? `, favori de ${pl(t.pin_count, "joueur")}` : ""}${t.archived ? ", archivé" : ""}</div></div>`;
}
const CHAMPS = [["numero", "Numéro (1 à 6 chiffres)", 6], ["prix", "Prix en $ (facultatif)", 12], ["prenom", "Prénom", 60], ["nom", "Nom", 60], ["fonction", "Métier ou fonction", 60], ["categorie", "Catégorie", 40], ["lieu", "Ville ou lieu", 60]];
function tgForm(id) {
  const t = TG.find(x => x.id === id) || {};
  ouvrirFiche(h`<div class="card moyenne"><div class="row"><h2>${id ? "Modifier le contact" : "Nouveau contact"}</h2><div class="sp"></div><button type="button" class="ico" data-do="fermer" aria-label="Fermer">${ico("fermer")}</button></div>
    <div class="formu">${CHAMPS.map(([k, l, m]) => h`<div><label class="f" for="tg-${k}">${l}</label><input id="tg-${k}" class="w100" maxlength="${m}" value="${k === "prix" ? prixTxt(t.prix).replace(" $", "") : t[k]}"></div>`)}<div><label class="f" for="tg-type">Type</label><select id="tg-type" class="w100">${[["", "Aucun"], ["achat", "Achat"], ["vente", "Vente"], ["service", "Service"]].map(([v, l]) => h`<option value="${v}">${l}</option>`)}</select></div><div class="large"><label class="f" for="tg-note">Note</label><input id="tg-note" class="w100" maxlength="300" value="${t.note}"></div></div>
    <label class="case fsec"><input type="checkbox" id="tg-public" ${t.is_public ? h`checked` : ""}> Partager avec tous les joueurs (sinon, toi seul le vois)</label><div class="err" id="tg-err"></div>
    <div class="actions"><button type="button" class="b" data-do="fermer">Annuler</button><button type="button" class="b g" data-do="tg-enregistrer" data-id="${id || ""}">Enregistrer</button></div></div>`);
  $("tg-type").value = t.type || ""; $("tg-numero").focus();
}
async function tgSave(id) {
  const v = Object.fromEntries([...CHAMPS.map(c => c[0]), "note"].map(k => [k, $("tg-" + k).value.trim() || null])), er = t => { $("tg-err").textContent = t; };
  if (!/^[0-9]{1,6}$/.test(v.numero || "")) return er("Le numéro doit faire 1 à 6 chiffres.");
  if (v.prix !== null) { v.prix = Number(v.prix.replace("$", "").replace(",", ".").trim()); if (!(v.prix >= 0 && v.prix < 1e6)) return er("Le prix doit être un nombre, par exemple 0,12."); v.prix = Math.round(v.prix * 100) / 100; }
  Object.assign(v, { type: $("tg-type").value || null, is_public: $("tg-public").checked });
  if (await faire(id ? sb.from("telegrams").update(v).eq("id", id) : sb.from("telegrams").insert(v), "Contact enregistré")) { fermerFiche(); loadTelegrams(); }
}
const tgPuis = async (p, bien) => { if (await faire(p, bien)) loadTelegrams(); };

// ------------------------------------------------------------------ paramètres
async function loadSettings() {
  const el = $("v-settings"); await Promise.all([loadSettingsRow(), loadRelease()]);
  const S = settings || { auto_allow: true, announce_level: "info" }, { count: n } = await sb.from("events").select("id", { count: "exact", head: true }); if (view !== "settings") return;
  rendre(el, h`<div class="grid g2"><div class="card"><h3>Nouveaux joueurs</h3>${choixInscriptions()}<p class="note">Les demandes, les blocages et les invitations sont dans la page <button type="button" class="lnk" data-do="vue" data-v="access">Accès</button>.</p></div>
    <div class="card"><h3>Annonce aux joueurs</h3><textarea id="st-ann" maxlength="500" data-inp="apercu" aria-label="Annonce" placeholder="Ex : Redémarrage du serveur à 21 h, arrêtez vos bots 5 minutes avant.">${S.announce}</textarea><div class="row outils"><select id="st-lvl" data-chg="apercu" aria-label="Importance">${Object.entries(ALVL).map(([k, [, t]]) => h`<option value="${k}">${t}</option>`)}</select><div class="sp"></div><button type="button" class="b" data-do="annonce-effacer">Effacer</button><button type="button" class="b g" data-do="annonce-publier">Publier</button></div><p class="note">Affichée dans le bot et en haut du panel.</p><div id="st-prev"></div></div>
    <div class="card"><h3>Mise à jour du bot</h3><p>Version publiée : <b>${REL ? REL.version : "?"}</b> <span class="note">${REL ? ago(REL.updated_at) : ""}</span></p><ol class="note"><li>Double-clique sur CONSTRUIRE_EXE.bat, puis essaie le nouveau BotReckless.exe.</li><li>Sur Google Drive : clic droit sur BotReckless.exe, « Gérer les versions », « Importer une nouvelle version ».</li><li>Écris ici le même numéro de version, puis publie : les bots la proposent dans l'heure.</li></ol><div class="row"><input id="rel-v" size="7" maxlength="12" placeholder="4.2" aria-label="Version"><input id="rel-n" class="flex1" maxlength="500" placeholder="Nouveautés, affichées aux joueurs" aria-label="Nouveautés"><button type="button" class="b g" data-do="publier">Publier</button></div><p class="note">À partir de la 4.0, un bot refuse tout fichier qui n'est pas signé avec ta clé ou dont la version ne correspond pas.</p>${V46() ? h`<h3>Version minimale</h3><div class="row"><input id="vmin" size="7" maxlength="12" placeholder="aucune" value="${S.version_min}" aria-label="Version minimale acceptée"><button type="button" class="b" data-do="version-min">Enregistrer</button><span class="note">${S.version_min ? `Les bots plus vieux que la ${S.version_min} sont refusés.` : "Toutes les versions sont acceptées."}</span></div><p class="note">Un bot trop ancien ne démarre plus le farm et demande au joueur d'installer la mise à jour. Laisse vide pour accepter tout le monde.</p>` : ""}</div>
    <div class="card"><h3>Alertes sur ton téléphone</h3><div id="al">${chargement}</div></div>
    <div class="card"><h3>Ménage et export</h3><p class="note">${nf(n)} événements enregistrés. Une fois par jour, quand tu ouvres le panel, l'historique de plus de 90 jours et les vieux rapports sont effacés.${S.last_cleanup ? ` Dernier ménage : ${ago(S.last_cleanup)}.` : ""}</p><div class="row outils"><button type="button" class="b" data-do="menage">Faire le ménage maintenant</button></div><div class="row outils"><select id="mt-d" aria-label="Âge"><option value="90">Plus de 90 jours</option><option value="60">Plus de 60 jours</option><option value="30">Plus de 30 jours</option></select><button type="button" class="b t-bad" data-do="effacer-historique">Supprimer l'historique</button></div><div class="row outils"><button type="button" class="b t-bad" data-do="effacer-rapports">Supprimer les rapports corrigés de plus de 30 jours</button></div><div class="row"><button type="button" class="b" data-do="csv-historique">Exporter l'historique (30 jours)</button><button type="button" class="b" data-do="csv-joueurs">Exporter les joueurs</button></div></div></div>`);
  $("st-lvl").value = de(ALVL, S.announce_level) ? S.announce_level : "info"; apercu(); carteAlertes();
}

// Le lien du salon Discord reste dans la base : le panel n'en connaît que la fin.
const AL = [["inscriptions", "Quelqu'un demande l'accès, avec un lien pour répondre depuis ton téléphone"], ["problemes", "Farm arrêté, personnage inconscient, plus rien à manger ou à boire"], ["silences", "Plus de nouvelles du bot (PC éteint, internet coupé)"], ["fins", "Objectif atteint"], ["tous", "Pour tous les joueurs (sinon, seulement ton bot)"]];
async function carteAlertes() {
  const { data: a, error } = await sb.rpc("alertes_etat"), el = $("al"); if (!el) return null;
  if (error || !a) { rendre(el, h`<p class="note">Pas encore installées dans la base de données.</p>`); return null; }
  const etat = m => m.code >= 200 && m.code < 300 ? h`<span class="t-ok">reçu</span>` : m.code || m.erreur ? h`<span class="t-bad">refusé (${m.erreur || m.code})</span>` : "envoyé";
  rendre(el, a.branche ? h`<div class="row outils">${pill("Branchées", "p-ok")}<span class="note">Lien terminé par ${a.fin}</span><div class="sp"></div><button type="button" class="b" data-do="al-essai">Envoyer un essai</button><button type="button" class="b t-bad" data-do="al-debrancher">Débrancher</button></div>
    ${AL.filter(([k]) => k in a).map(([k, t]) => h`<label class="case"><input type="checkbox" data-chg="alertes" data-k="${k}" ${a[k] ? h`checked` : ""}> ${t}</label>`)}
    <h3>Derniers messages</h3>${(a.derniers || []).length ? a.derniers.map(m => h`<div class="note">${fmt(m.ts)}, ${etat(m)} : ${String(m.texte || "").replaceAll("**", "").slice(0, 140)}</div>`) : h`<p class="note">Aucun pour l'instant.</p>`}`
    : h`<p class="note">Un message sur ton Discord quand un farm s'arrête tout seul, ou quand un personnage n'a plus rien à manger ou à boire. Même si le PC s'éteint.</p>
    <ol class="note"><li>Dans Discord, crée un salon privé, par exemple « alertes-bot ».</li><li>Ouvre ses réglages (roue dentée), puis Intégrations, Webhooks, Nouveau webhook, et « Copier l'URL du webhook ».</li><li>Colle ce lien ici. Ne le donne à personne : avec lui, on peut écrire dans ton salon.</li><li>Sur ton téléphone : appui long sur le salon, Notifications, « Tous les messages ».</li></ol>
    <div class="row"><input id="al-lien" class="flex1" type="password" autocomplete="off" maxlength="200" placeholder="https://discord.com/api/webhooks/..." aria-label="Lien du webhook Discord"><button type="button" class="b g" data-do="al-brancher">Brancher</button></div>`);
  return a;
}
async function essayerAlertes() {
  if (!await faire(sb.rpc("alertes_essai"))) return;
  dire("Essai envoyé...");
  for (let i = 0; i < 5; i++) {                                                   // la réponse de Discord arrive une ou deux secondes après
    await new Promise(r => setTimeout(r, 1500)); const a = await carteAlertes(), m = a && (a.derniers || [])[0]; if (!m) return;
    if (m.code >= 200 && m.code < 300) return dire("C'est arrivé : regarde ton Discord.");
    if (m.code || m.erreur) return dire([401, 403, 404].includes(m.code) ? "Discord ne connaît plus ce lien. Refais un webhook et colle le nouveau lien." : `Discord a refusé (${m.erreur || m.code}).`, true);
  }
  dire("Pas encore de réponse de Discord. Regarde dans ton salon.", true);
}
function apercu() { const t = $("st-ann").value.trim(); rendre($("st-prev"), t ? h`<label class="f">Aperçu</label>${banniere(t, $("st-lvl").value)}` : h``); }
async function annoncer(t) { if (await faire(sb.from("app_settings").update({ announce: t || null, announce_level: $("st-lvl").value, updated_at: new Date().toISOString() }).eq("id", 1), t ? "Annonce publiée" : "Annonce effacée")) { if (!t) $("st-ann").value = ""; apercu(); loadSettingsRow(); } }
async function publier() {
  const v = $("rel-v").value.trim(), n = $("rel-n").value.trim();
  if (!/^\d{1,3}(\.\d{1,3}){1,3}$/.test(v)) return dire("Numéro de version invalide. Exemple : 4.1", true);
  const recul = REL && cmpv(v, REL.version) <= 0;
  if (!await boite({ titre: `Publier la version ${v} ?`, texte: recul ? `Attention : elle n'est pas plus récente que la ${REL.version}.` : "Tous les bots vont la proposer. Le fichier doit déjà être sur Google Drive.", ok: "Publier", danger: recul })) return;
  if (await faire(sb.from("app_release").update({ version: v, notes: n || null, updated_at: new Date().toISOString() }).eq("id", 1), `Version ${v} publiée`)) loadSettings();
}
async function removeImages(l) { for (let i = 0; i < l.length; i += 100) await sb.storage.from("qte-reports").remove(l.slice(i, i + 100)); }
async function cleanup(force) { const { data, error } = await sb.rpc("auto_cleanup", { p_force: !!force }); if (error || !data) return null; await removeImages(data.images || []); return data; }
async function effacer(table, filtre, jours, mot) {
  const lim = new Date(Date.now() - jours * 86400000).toISOString(), { count } = await filtre(sb.from(table).select("id", { count: "exact", head: true })).lt("ts", lim);
  if (!count) return dire(`Aucun ${mot} de plus de ${jours} jours.`);
  if (!await boite({ titre: "Supprimer définitivement ?", texte: `${pl(count, mot)} de plus de ${jours} jours. C'est irréversible.`, ok: "Supprimer", danger: true })) return;
  if (table === "qte_reports") { const { data } = await filtre(sb.from(table).select("images")).lt("ts", lim); await removeImages((data || []).flatMap(r => r.images || [])); }
  await faire(filtre(sb.from(table).delete()).lt("ts", lim), `${pl(count, mot)} supprimé${count > 1 ? "s" : ""}`);
}
function csv(lignes, nom) {
  // un pseudo qui commence par = + - @ serait exécuté comme une formule par Excel : on le neutralise
  const c = v => { v = String(v ?? ""); if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+([.,]\d+)?$/.test(v)) v = "'" + v; return /[;"\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + lignes.map(l => l.map(c).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" })); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function csvJoueurs() {
  if (!Object.keys(PSTATS).length) { const S = await stats(7); PSTATS = Object.fromEntries(((S && S.users) || []).map(u => [u.u, u])); await loadDecided(); }
  csv([["Pseudo", "Acces", "Jusqu'au", "Raison", "Role", "Version", "PC", "Cycles 7j", "QTE 7j", "Rates 7j", "Reussite %", "Or 7j", "Farm 7j (min)", "Derniere activite", "Inscrit le", "Note"], ...profiles.map(p => { const u = PSTATS[p.id] || {}; return [p.pseudo, de(STATUTS, statut(p), ["?"])[0].toLowerCase(), p.acces_fin || p.bloque_fin || "", p.motif || "", p.role, p.bot_version, p.pc_info, u.c || 0, u.q || 0, u.f || 0, rateOf(u.q, u.f) ?? "", orDe(u), Math.round((u.farm_s || 0) / 60), p.last_seen, p.created_at, noteDe(p)]; })], "joueurs_bot_reckless.csv");
}
async function csvHistorique() {
  dire("Préparation..."); const l = [["Date", "Joueur", "Evenement", "Activite", "Details"]];
  for (let i = 0; ; i += 1000) { const { data } = await sb.from("events").select("*").gte("ts", new Date(Date.now() - 30 * 86400000).toISOString()).order("ts").range(i, i + 999); (data || []).forEach(e => l.push([e.ts, pname(e.user_id), e.kind, e.activity, JSON.stringify(e.data || {})])); if (!data || data.length < 1000) break; }
  csv(l, "historique_30j_bot_reckless.csv"); dire(pl(l.length - 1, "événement") + " exporté" + (l.length > 2 ? "s" : ""));
}

// ------------------------------------------------------------------ clics et changements
const tg = d => TG.find(t => t.id === Number(d.id)) || {};
const ACTIONS = {
  vue: d => show(d.v), fermer: fermerFiche, fiche: d => openFiche(d.id), modifier: d => editPlayer(d.id), rapport: d => openReport(Number(d.id)),
  periode: d => { DAYS = Number(d.v); document.querySelectorAll("#period button").forEach(b => b.classList.toggle("on", b.dataset.v === d.v)); show(view); },
  quitter: async () => { await sb.auth.signOut({ scope: "local" }); location.reload(); },
  decider: async d => { const f = !$("fiche").classList.contains("hidden"), m = f && !!$("ed-ps"); if (await decider([d.id], d.v, { direct: d.direct === "1" }) && f) (m ? editPlayer : openFiche)(d.id); },
  "acces-onglet": d => { ONGLET = Object.hasOwn(ONGLETS, d.v) ? d.v : "demandes"; if (view !== "access") return show("access"); rendreAcces(); ONGLETS[ONGLET][1](); if (ONGLET === "demandes") chargerDemandes(); },
  "demande-accepter": async d => { const s = $("dd-" + d.id); await decider([d.id], "accepter", { heures: s && s.value ? Number(s.value) : null, direct: true }); },
  "inv-creer": creerInvitation, "inv-copier": d => { const i = (INVITS || []).find(x => x.id === Number(d.id)); if (i) copier(messageInvitation(i), "Invitation copiée, colle-la à ton ami"); },
  "inv-fermer": async d => { const i = (INVITS || []).find(x => x.id === Number(d.id)); if (i && await boite({ titre: "Fermer cette invitation ?", texte: "Son code ne marchera plus. Ceux qui sont déjà entrés gardent leur accès.", ok: "Fermer", danger: true }) && await faire(sb.rpc("invitation_fermer", { p_id: i.id }), "Invitation fermée")) chargerInvitations(); },
  "ordi": async d => { const o = (ORDIS || []).find(x => x.id === Number(d.id)), t = { debloquer: ["Débloquer", "Celui qui l'utilise pourra s'inscrire à nouveau."], bloquer: ["Bloquer", "Il sera refusé, quel que soit le pseudo."], oublier: ["Oublier", "Il sera traité comme un ordinateur jamais vu."] }[d.v]; if (o && t && await boite({ titre: `${t[0]} ${o.nom || "cet ordinateur"} ?`, texte: t[1], ok: t[0], danger: d.v === "bloquer" }) && await faire(sb.rpc("acces_ordinateur", { p_id: o.id, p_action: d.v }), "Fait")) chargerOrdinateurs(); },
  motif: d => { $("dc-m").value = d.v; $("dc-m").focus(); }, "version-min": changerVersionMin, "ecrire-admin": ecrireAdmin, "pub-repondre": d => repondreDepuisDiscord(d.v), "pub-copier": d => copier(d.v, "Code copié"),
  filtre: d => { if (Object.hasOwn(PFILTERS, d.v)) PF = d.v; if (view === "players") renderPlayers(); else show("players"); },
  tri: d => { PSORT = PSORT.k === d.v ? { k: d.v, d: -PSORT.d } : { k: d.v, d: d.v === "pseudo" ? 1 : -1 }; renderPlayers(); },
  rapports: d => { $("rp-user").value = ""; $("rp-status").value = d.v; show("reports"); },
  "rapports-de": d => { fermerFiche(); $("rp-user").value = d.id; $("rp-status").value = ""; show("reports"); },
  "tout-autoriser": () => { const l = DEMANDES.length ? DEMANDES.filter(d => d.statut === "attente").map(d => d.id) : profiles.filter(isPending).map(p => p.id); if (l.length) decider(l, "accepter"); },
  lot: async d => { const l = choisis(); if (l.length && await decider(l.map(p => p.id), d.v)) { PSEL.clear(); renderPlayers(); } },
  "lot-rien": () => { PSEL.clear(); renderPlayers(); },
  ordre: d => ordre(d.id, d.v), "ordre-activite": d => ordre(d.id, "activity", $("cd-act").value),
  "ordre-message": async d => { const m = $("cd-msg").value.trim(); if (m) { await ordre(d.id, "message", m); $("cd-msg").value = ""; } },
  "enregistrer-joueur": d => enregistrerJoueur(d.id),
  "supprimer-joueur": async d => { const p = profiles.find(x => x.id === d.id); if (p && await boite({ titre: `Supprimer ${nomP(p)} ?`, texte: "Son compte, ses statistiques et ses rapports seront effacés définitivement." + (statut(p) === "bloque" ? " Son ordinateur restera bloqué." : " S'il rouvre le bot, il repartira de zéro."), ok: "Supprimer", danger: true }) && await faire(sb.rpc("admin_delete_user", { p_user: p.id }), "Compte supprimé")) { fermerFiche(); rafraichir(); } },
  "enregistrer-rapport": () => saveReport("Enregistré"),
  "copier-rapport": () => { const r = RAP; if (r) copier(`RAPPORT BOT RECKLESS n° ${r.id}\nType : ${r.kind} | QTE : ${r.qte_type || "?"} | Activité : ${r.activity || "?"}\nJoueur : ${pname(r.user_id)} | Version : ${r.bot_version} | PC : ${r.pc_info || "?"}\nDate : ${fmt(r.ts)}\nMessage : ${r.message || ""}\nRéglages : ${JSON.stringify(r.config || {})}\n\n--- JOURNAL ---\n${r.log_tail || ""}`, "Rapport copié, colle-le à Claude"); },
  instructions: () => copier(`Bot Reckless, comment démarrer\n\n1) Télécharge le bot : ${lienSur(REL && REL.url) || "(demande le lien à l'admin)"}\n2) Double-clique sur BotReckless.exe (un raccourci apparaît sur ton Bureau).\n3) Choisis ton pseudo et dis-moi qui tu es. Ni email, ni mot de passe.${modeIns() === "libre" ? "" : " Le bot se débloque tout seul dès que je t'accepte."}\n4) Pour voir tes statistiques en ligne, clique sur « Panel en ligne » dans le bot.\n\nUn souci ? Page « Aide » du bot, bouton « Vérifier ».`, "Instructions copiées, colle-les dans Discord"),
  "csv-joueurs": csvJoueurs, "csv-historique": csvHistorique,
  "tg-nouveau": () => tgForm(), "tg-modifier": d => tgForm(Number(d.id)), "tg-enregistrer": d => tgSave(Number(d.id)),
  "tg-favori": d => tgPuis(tg(d).is_pinned ? sb.from("telegram_pins").delete().eq("telegram_id", tg(d).id) : sb.from("telegram_pins").insert({ telegram_id: tg(d).id })),
  "tg-copier": d => copier(String(tg(d).numero), "Numéro copié"),
  "tg-partager": d => { const t = tg(d); copier(["#" + t.numero, [t.prenom, t.nom].filter(Boolean).join(" "), t.fonction, t.lieu, prixTxt(t.prix)].filter(Boolean).join(" - ") + (t.note ? ` (${t.note})` : ""), "Fiche copiée"); },
  "tg-note": async d => { const v = await boite({ titre: "Ma note privée", texte: `Visible par toi seul, sur le n° ${tg(d).numero}.`, champ: tg(d).my_note || "", maxi: 300, ok: "Enregistrer" }); if (v !== null) tgPuis(sb.rpc("telegram_set_note", { p_id: tg(d).id, p_note: v }), "Note enregistrée"); },
  "tg-prix": async d => { const { data, error } = await sb.rpc("telegram_prices", { p_id: tg(d).id }); ouvrirFiche(h`<div class="card petite"><h2>Prix du n° ${tg(d).numero}</h2><div class="fsec">${error ? error.message : (data || []).length ? data.map(r => h`<div class="row"><span class="note">${jour(r.at)}</span><div class="sp"></div><b class="t-ok">${prixTxt(r.prix)}</b></div>`) : "Aucun changement de prix."}</div><div class="actions"><button type="button" class="b" data-do="fermer">Fermer</button></div></div>`); },
  "tg-public": d => tgPuis(sb.from("telegrams").update({ is_public: !tg(d).is_public }).eq("id", tg(d).id), tg(d).is_public ? "Contact privé" : "Contact partagé"),
  "tg-archiver": d => tgPuis(sb.from("telegrams").update({ archived: !tg(d).archived }).eq("id", tg(d).id), tg(d).archived ? "Contact remis" : "Contact archivé"),
  "tg-supprimer": async d => { if (await boite({ titre: `Supprimer le n° ${tg(d).numero} ?`, texte: tg(d).is_public ? "Il disparaîtra pour tous les joueurs." : "C'est irréversible.", ok: "Supprimer", danger: true })) tgPuis(sb.from("telegrams").delete().eq("id", tg(d).id), "Contact supprimé"); },
  "annonce-publier": () => annoncer($("st-ann").value.trim()), "annonce-effacer": () => annoncer(""), publier,
  "al-brancher": async () => { const l = $("al-lien").value.trim(); if (!l) return dire("Colle d'abord le lien.", true); if (await faire(sb.rpc("alertes_regler", { p_lien: l }))) { await carteAlertes(); essayerAlertes(); } },
  "al-essai": essayerAlertes,
  "al-debrancher": async () => { if (await boite({ titre: "Débrancher les alertes ?", texte: "Tu ne recevras plus de message sur Discord. Pense à supprimer aussi le webhook dans Discord.", ok: "Débrancher", danger: true }) && await faire(sb.rpc("alertes_regler", { p_lien: "" }), "Alertes débranchées")) carteAlertes(); },
  menage: async () => { dire("Ménage en cours..."); const d = await cleanup(true); dire(d ? `Effacé : ${pl(d.events, "événement")}, ${pl(d.reports, "rapport")}, ${pl((d.images || []).length, "image")}` : "Ménage impossible", !d); },
  "effacer-historique": () => effacer("events", q => q, Number($("mt-d").value), "événement"), "effacer-rapports": () => effacer("qte_reports", q => q.eq("status", "corrige"), 30, "rapport")
};
const CHANGEMENTS = {
  duree: e => { const j = $("dc-j"), x = e.value === "x"; j.classList.toggle("hidden", !x); if (x) j.focus(); },
  alertes: async e => { if (!await faire(sb.rpc("alertes_regler", { p_options: { [e.dataset.k]: e.checked } }), "Enregistré")) e.checked = !e.checked; },
  choix: e => { if (e.checked) PSEL.add(e.dataset.id); else PSEL.delete(e.dataset.id); renderSelBar(); }, tous: e => { PLIST.forEach(id => e.checked ? PSEL.add(id) : PSEL.delete(id)); renderPlayers(); },
  opt: e => e.closest(".grid").querySelectorAll(".opt").forEach(o => o.classList.toggle("on", o.querySelector("input").checked)), rapport: () => saveReport("Enregistré"), apercu,
  inscriptions: async e => {
    const v = e.value, maj = V46() ? { inscriptions: v } : { auto_allow: v === "libre" };
    if (await faire(sb.from("app_settings").update({ ...maj, updated_at: new Date().toISOString() }).eq("id", 1), "Inscriptions : " + de(MODES, v, [v])[0].toLowerCase()) && settings) Object.assign(settings, maj, { auto_allow: v === "libre" });
    const a = modeIns(), c = e.closest(".choix"); c.querySelectorAll(".opt").forEach(o => { const i = o.querySelector("input"); i.checked = i.value === a; o.classList.toggle("on", i.checked); });
  }
};
document.addEventListener("click", e => { const b = e.target.closest("[data-do]"); if (b && !b.disabled && Object.hasOwn(ACTIONS, b.dataset.do)) { e.preventDefault(); ACTIONS[b.dataset.do](b.dataset); } else if (e.target.id === "fiche") fermerFiche(); });
document.addEventListener("change", e => { const c = e.target.dataset && e.target.dataset.chg; if (c && Object.hasOwn(CHANGEMENTS, c)) CHANGEMENTS[c](e.target); });
document.addEventListener("input", e => { if (e.target.dataset && e.target.dataset.inp === "apercu") apercu(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") fermerFiche(); });
$("p-q").oninput = renderPlayers; $("tg-search").oninput = applyTg; ["tg-fcat", "tg-sort", "tg-arch"].forEach(i => { $(i).onchange = applyTg; });
["h-user", "h-kind", "h-day"].forEach(i => { $(i).onchange = loadHistory; }); ["rp-user", "rp-kind", "rp-status"].forEach(i => { $(i).onchange = loadReports; }); $("lg-act").onchange = loadLog;

// ------------------------------------------------------------------ démarrage
function dehors(texte) { $("app").classList.add("hidden"); fermerFiche(); if (texte) $("login-txt").textContent = texte; $("v-login").classList.remove("hidden"); }
async function boot() {
  const pub = /^#(demande|invitation)=([A-Za-z0-9-]{4,80})$/.exec(location.hash);
  if (pub) return (pub[1] === "demande" ? pageDemande : pageInvitation)(pub[2]);                     // liens envoyés sur Discord ou à un ami : sans compte
  const voulue = (/[#&]vue=(\w{1,20})/.exec(location.hash) || [])[1];                                // le bot peut demander une page précise
  const { data: { session } } = await sb.auth.getSession();
  if (/access_token=/.test(location.hash)) history.replaceState(null, "", location.pathname);       // l'accès ne reste pas dans l'adresse
  if (!session) return dehors();
  const { data: p } = await sb.from("profiles").select("*").eq("id", session.user.id).single();
  me = p || { id: session.user.id, role: "player", allowed: true, email: session.user.email };
  if (session.expires_at) setTimeout(() => { sb.auth.signOut({ scope: "local" }); dehors("Ton accès d'une heure est terminé. Clique à nouveau sur « Panel en ligne » dans le bot."); }, Math.max(1000, session.expires_at * 1000 - Date.now()));
  $("me-name").textContent = nomP(me); $("me-role").textContent = isAdm() ? "Administrateur" : "Joueur"; $("me-av").textContent = nomP(me).charAt(0).toUpperCase();
  $("app").classList.remove("hidden");
  await Promise.all([loadProfiles(), loadStatus(), loadSettingsRow()]);
  buildNav(); fillUserSelects(); if (isAdm()) { $("rp-status").value = "nouveau"; loadDecided().then(chargerDemandes); }
  show(voulue || "dash"); refreshBadge(); loadRelease();
  sb.channel("live").on("postgres_changes", { event: "*", schema: "public", table: "bot_status" }, m => { if (m.new && m.new.user_id) status[m.new.user_id] = m.new; if (view === "live") renderLive(); })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "qte_reports" }, () => { refreshBadge(); if (view === "reports") loadReports(); }).subscribe();
  setInterval(async () => { if (document.hidden) return; await loadProfiles(); loadSettingsRow(); if (["live", "players", "dash"].includes(view)) (view === "players" ? renderPlayers : VIEWS[view].f)(); }, 60000);
  if (isAdm()) setInterval(() => { if (!document.hidden) chargerDemandes(true); }, 20000);              // une demande d'accès n'attend pas une minute
  document.addEventListener("visibilitychange", () => { if (!document.hidden && view === "dash") loadDash(); });
  if (isAdm()) cleanup(false);
}
boot().catch(e => { console.error(e); dehors("Le panel n'arrive pas à joindre le serveur. Réessaie dans un instant."); });
})();

'use strict';
/*
 * KerjaPriangan - portal lowongan Garut, Bandung, dan WFH.
 * Server Node.js tanpa dependensi. Jalankan: node server.js
 * Konfigurasi lewat environment variable:
 *   PORT       port server (bawaan 4173)
 *   SITE_URL   alamat publik situs untuk canonical/sitemap (bawaan http://localhost:PORT)
 *   ADMIN_PIN  PIN halaman /admin (WAJIB diganti sebelum deploy)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
// Di Vercel (serverless) filesystem proyek read-only: data kerja disalin ke /tmp.
// Tulisan admin di sana sementara (hilang saat instance berganti) sampai pindah ke database.
const DATA_DIR = process.env.VERCEL ? '/tmp/kerjapriangan-data' : path.join(ROOT, 'data');
if (process.env.VERCEL) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    for (const name of ['articles.json', 'jobs.json']) {
      const target = path.join(DATA_DIR, name);
      if (!fs.existsSync(target)) fs.copyFileSync(path.join(ROOT, 'data', name), target);
    }
  } catch (err) { console.error('Gagal menyiapkan data /tmp', err); }
}
const PORT = Number(process.env.PORT || 4173);
let SITE_URL = (process.env.SITE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const ADMIN_PIN = process.env.ADMIN_PIN || '123456';
// Preview di Vercel selalu noindex kecuali dimatikan eksplisit (PREVIEW_NOINDEX=0 saat domain asli aktif).
const PREVIEW_NOINDEX = process.env.PREVIEW_NOINDEX === '1' || (Boolean(process.env.VERCEL) && process.env.PREVIEW_NOINDEX !== '0');
// Naikkan versi ini tiap style.css berubah: HP pengunjung tidak boleh memakai CSS lama dari cache
// (pernah kejadian: HTML baru + CSS lama = menu hamburger rusak tanpa styling).
const ASSET_V = '20261230-4';
const SESSION_SECRET = crypto.createHash('sha256').update('kerjapriangan:' + ADMIN_PIN).digest('hex');

function readJson(name, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8')); }
  catch { return fallback; }
}
function writeJson(name, value) {
  const tmp = path.join(DATA_DIR, name + '.tmp');
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
  fs.renameSync(tmp, path.join(DATA_DIR, name));
}
const loadArticles = () => readJson('articles.json', []);
const loadJobs = () => readJson('jobs.json', []);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugify = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90) || 'tanpa-judul';

const BULAN = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function fmtDate(iso) {
  const d = new Date(iso + 'T00:00:00+07:00');
  if (isNaN(d)) return esc(iso);
  return `${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
function todayWib() {
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date());
}

const CATEGORIES = {
  garut: { name: 'Garut', kind: 'job', match: 'Garut', title: 'Lowongan kerja Garut', desc: 'Info lowongan kerja di Garut untuk lulusan SMA/SMK, dikurasi dari sumber resmi. Melamar selalu gratis.' },
  bandung: { name: 'Bandung', kind: 'job', match: 'Bandung', title: 'Lowongan kerja Bandung', desc: 'Info lowongan kerja di Kota dan Kabupaten Bandung untuk lulusan SMA/SMK, dikurasi dari sumber resmi.' },
  wfh: { name: 'WFH', kind: 'job', match: 'WFH', title: 'Lowongan kerja dari rumah (WFH)', desc: 'Peluang kerja dari rumah untuk admin, customer service, dan posisi remote lain di Indonesia.' },
  karier: { name: 'Karier', kind: 'article', match: null, title: 'Panduan karier', desc: 'Panduan melamar kerja, membuat CV, menghadapi wawancara, dan mengenali lowongan palsu.' },
};

function adSlot(label) {
  // Slot iklan AdSense. Setelah akun AdSense disetujui, ganti isi div ini
  // dengan kode unit iklan dari AdSense. Jangan klik iklan sendiri.
  return `<div class="ad" data-ad-slot="${esc(label)}" aria-label="Ruang iklan">Ruang iklan</div>`;
}


function logoLockup(extraClass = '') {
  return `<a class="logo ${extraClass}" href="/" aria-label="KerjaPriangan, beranda"><span class="logo-word">Kerja<span class="logo-priangan">Priangan</span></span></a>`;
}
const ICON = {
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
  briefcase: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>',
};

function layout({ title, desc, canonicalPath, active, body, jsonLd }) {
  const canonical = SITE_URL + canonicalPath;
  const menuGroups = [
    ['Lowongan', [['/', 'Beranda', 'beranda'], ['/kategori/garut', 'Lowongan Garut', 'garut'],
      ['/kategori/bandung', 'Lowongan Bandung', 'bandung'], ['/kategori/wfh', 'Lowongan WFH', 'wfh'],
      ['/cari', 'Cari Lowongan', 'cari']]],
    ['Artikel dan panduan', [['/kategori/karier', 'Panduan Karier', 'karier'], ['/anti-penipuan', 'Anti Penipuan', 'anti-penipuan']]],
    ['Lainnya', [['/tentang', 'Tentang kami', 'tentang'], ['/kontak', 'Kontak dan redaksi', 'kontak'],
      ['/privasi', 'Kebijakan privasi', 'privasi'], ['/disclaimer', 'Disclaimer', 'disclaimer']]],
  ];
  const menu = menuGroups.map(([group, links]) => `<div class="menu-group"><h2>${group}</h2>${links.map(([href, label, key]) =>
    `<a href="${href}"${active === key ? ' class="active" aria-current="page"' : ''}>${label}</a>`).join('')}</div>`).join('');
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${PREVIEW_NOINDEX ? '<meta name="robots" content="noindex,nofollow">' : ''}
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="KerjaPriangan">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:locale" content="id_ID">
<meta name="twitter:card" content="summary">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Outfit:wght@600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css?v=${ASSET_V}">
<style>
/* CSS kritis header/menu: menu tidak boleh rusak walau style.css gagal termuat / kena cache lama. */
[hidden]{display:none!important}
header.site{background:#fff;border-bottom:1px solid #dbe5ee;position:sticky;top:0;z-index:50}
.header-in{display:flex;align-items:center;gap:32px;padding-top:14px;padding-bottom:14px;position:relative}
.logo{display:inline-flex;align-items:center;flex:none;text-decoration:none}
.logo-word{font-family:Outfit,Inter,sans-serif;font-size:27px;font-weight:800;letter-spacing:-.7px;color:#0b2f4a;line-height:1;white-space:nowrap}
.logo-priangan{color:#0b2f4a}
.menu-btn{margin-left:auto;flex:none;width:48px;height:48px;border:1px solid #0b2f4a;border-radius:11px;background:#0b2f4a;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:0}
.menu-btn span{display:block;width:24px;height:3px;border-radius:2px;background:#fff}
.menu-panel{position:absolute;top:calc(100% + 10px);right:24px;width:min(340px,calc(100vw - 32px));max-height:calc(100vh - 110px);overflow:auto;background:#fff;border:1px solid #dbe5ee;border-radius:16px;box-shadow:0 22px 50px rgba(11,47,74,.18);padding:10px;z-index:60}
.menu-group{padding:8px 6px 10px}.menu-group+.menu-group{border-top:1px solid #e6edf3}
.menu-group h2{font-size:12.5px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#7a8a94;margin:4px 10px 7px}
.menu-group a{display:block;color:#1c2b36;font-weight:650;font-size:15.5px;padding:10px;border-radius:9px;text-decoration:none}
@media(max-width:600px){.header-in{gap:14px;padding-top:11px;padding-bottom:11px}.logo-word{font-size:23px}.menu-btn{width:44px;height:44px}.menu-panel{right:16px}}
</style>
<script>if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&'IntersectionObserver'in window)document.documentElement.classList.add('js-reveal');</script>
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''}
</head>
<body>
<a class="skip" href="#isi">Lewati ke isi</a>
<header class="site"><div class="wrap header-in">
  ${logoLockup()}
  <button type="button" class="menu-btn" id="menuBtn" aria-label="Buka menu" aria-expanded="false" aria-controls="menuPanel">
    <span></span><span></span><span></span>
  </button>
  <nav class="menu-panel" id="menuPanel" aria-label="Menu utama" hidden>${menu}</nav>
</div></header>
${body}
<footer><div class="wrap">
<div class="footer-grid">
<div>${logoLockup('logo-footer')}
<p>Portal info lowongan dan panduan karier untuk wilayah Priangan (Garut, Bandung, dan sekitarnya) serta peluang kerja dari rumah. Lowongan dikurasi dari sumber resmi dan diarahkan ke laman lamaran aslinya.</p></div>
<div><h3>Menu</h3><a href="/">Beranda</a><a href="/kategori/garut">Lowongan Garut</a><a href="/kategori/bandung">Lowongan Bandung</a><a href="/kategori/wfh">Lowongan WFH</a><a href="/cari">Cari lowongan</a></div>
<div><h3>Bantuan</h3><a href="/tentang">Tentang kami</a><a href="/kontak">Kontak dan redaksi</a><a href="/anti-penipuan">Laporkan penipuan</a></div>
<div><h3>Kebijakan</h3><a href="/privasi">Kebijakan privasi</a><a href="/disclaimer">Disclaimer</a><a href="/anti-penipuan">Anti penipuan</a></div>
</div>
<div class="copy"><span>© ${new Date().getFullYear()} KerjaPriangan. Lowongan bertanda contoh adalah data latihan, bukan lowongan aktif.</span><span>Melamar kerja selalu gratis.</span></div>
</div></footer>
<script>
(function(){
  var btn=document.getElementById('menuBtn'), panel=document.getElementById('menuPanel');
  if(!btn||!panel) return;
  function setMenu(open){
    panel.hidden=!open;
    btn.setAttribute('aria-expanded', open?'true':'false');
    btn.setAttribute('aria-label', open?'Tutup menu':'Buka menu');
    btn.classList.toggle('open', open);
  }
  btn.addEventListener('click', function(e){ e.stopPropagation(); setMenu(panel.hidden); });
  panel.addEventListener('click', function(e){ e.stopPropagation(); });
  document.addEventListener('click', function(){ if(!panel.hidden) setMenu(false); });
  document.addEventListener('keydown', function(e){
    if(e.key==='Escape' && !panel.hidden){ setMenu(false); btn.focus(); }
  });
})();
/* Animasi scroll (Fade Up + Stagger): kartu/judul muncul halus dari bawah saat masuk layar,
   kartu dalam satu grid bergiliran. Mati total bila pengguna memilih reduced motion. */
(function(){
  if(!document.documentElement.classList.contains('js-reveal')) return;
  var io = new IntersectionObserver(function(entries){
    entries.forEach(function(en){
      if(en.isIntersecting){ en.target.classList.add('in-view'); io.unobserve(en.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  function tag(root){
    root.querySelectorAll('.jobs > .job, .articles > .card').forEach(function(el){
      if(el.classList.contains('reveal')) return;
      var i = Array.prototype.indexOf.call(el.parentElement.children, el);
      el.style.setProperty('--reveal-delay', ((i % 3) * 90) + 'ms');
      el.classList.add('reveal'); io.observe(el);
    });
    root.querySelectorAll('.hero-copy, .featured-card, .section-head, .chips, .box, aside .box').forEach(function(el){
      if(el.classList.contains('reveal')) return;
      el.classList.add('reveal'); io.observe(el);
    });
  }
  tag(document);
  /* Kartu hasil pencarian yang disisipkan belakangan ikut beranimasi. */
  new MutationObserver(function(muts){
    muts.forEach(function(m){ m.addedNodes.forEach(function(n){ if(n.nodeType === 1) tag(n.parentElement || document); }); });
  }).observe(document.body, { childList: true, subtree: true });
})();
</script>
</body></html>`;
}

function jobCard(job) {
  return `<article class="job">
<div class="job-top"><span class="source-pill">${esc(job.source)}</span>${job.example ? '<span class="badge example-tag">Contoh</span>' : ''}</div>
<h3><a href="/lowongan/${esc(job.slug)}">${esc(job.title)}</a></h3>
<div class="company">${esc(job.company)}</div>
<div class="meta">
<span>${ICON.pin}${esc(job.location)}</span>
<span>${ICON.briefcase}${esc(job.type || 'Full-time')} &middot; ${esc(job.education || 'SMA/SMK')}</span>
<span>${ICON.calendar}Batas lamaran ${fmtDate(job.deadline)}</span>
</div>
<div class="job-foot"><span class="badge">${esc(job.category)}</span><a class="job-link" href="/lowongan/${esc(job.slug)}">Lihat detail</a></div>
</article>`;
}

function articleCard(a) {
  return `<article class="card">
<div class="job-top"><span class="source-pill">${esc(a.category)}</span></div>
<h3><a href="/artikel/${esc(a.slug)}">${esc(a.title)}</a></h3>
<p>${esc(a.excerpt)}</p>
<div class="meta"><span>${ICON.calendar}${fmtDate(a.date)}</span><span>${ICON.clock}${esc(a.readMinutes || 5)} menit baca</span></div>
<div class="job-foot"><span></span><a class="job-link" href="/artikel/${esc(a.slug)}">Baca panduan</a></div>
</article>`;
}

function sidebar(articles, jobs) {
  const latest = jobs.slice().sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 5);
  return `<aside>
<div class="box"><h2>Lowongan terbaru</h2><ol class="popular">
${latest.map((j) => `<li><div><a href="/lowongan/${esc(j.slug)}">${esc(j.title)}</a><span>${esc(j.category)} • Batas ${fmtDate(j.deadline)}</span></div></li>`).join('')}
</ol></div>
<div class="box region"><h2>Lowongan per wilayah</h2>
<a href="/kategori/garut">Garut <span>${jobs.filter((j) => j.category === 'Garut').length} lowongan</span></a>
<a href="/kategori/bandung">Bandung <span>${jobs.filter((j) => j.category === 'Bandung').length} lowongan</span></a>
<a href="/kategori/wfh">WFH / Remote <span>${jobs.filter((j) => j.category === 'WFH').length} lowongan</span></a></div>
<div class="box notice"><h2>Waspada penipuan</h2>
<p>Jika ada pihak meminta transfer untuk "biaya administrasi", "deposit seragam", atau "pelatihan wajib", jangan dibayar. <a href="/anti-penipuan">Baca panduannya</a>.</p></div>
${adSlot('sidebar')}
</aside>`;
}

function searchForm(q = '', wilayah = '') {
  const opts = [['', 'Semua wilayah'], ['Garut', 'Garut'], ['Bandung', 'Bandung'], ['WFH', 'WFH / Remote']];
  return `<form class="search" action="/cari" method="get" role="search">
<span class="search-icon">${ICON.search}</span><input type="search" name="q" value="${esc(q)}" placeholder="Cari posisi, misalnya: admin, kasir, operator" aria-label="Kata kunci">
<select name="wilayah" aria-label="Wilayah">${opts.map(([v, l]) => `<option value="${v}"${wilayah === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
<button class="btn" type="submit">Cari</button></form>`;
}


function filterChips(activeKey) {
  const chips = [['semua', 'Semua', '/'], ['garut', 'Garut', '/kategori/garut'], ['bandung', 'Bandung', '/kategori/bandung'],
    ['wfh', 'WFH / Remote', '/kategori/wfh']];
  return `<div class="chips" role="navigation" aria-label="Filter wilayah">${chips.map(([key, label, href]) =>
    `<a class="chip${activeKey === key ? ' active' : ''}" href="${href}"${activeKey === key ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</div>`;
}

function homePage() {
  const jobs = loadJobs().slice().sort((a, b) => a.deadline.localeCompare(b.deadline));
  const featured = jobs[0];
  const featuredCard = featured ? `<article class="featured-card">
<div class="job-top"><span class="source-pill">${esc(featured.source)}</span>${featured.example ? '<span class="badge example-tag">Contoh</span>' : ''}</div>
<h2><a href="/lowongan/${esc(featured.slug)}">${esc(featured.title)}</a></h2>
<div class="featured-meta">
<span>${ICON.pin}${esc(featured.location)}</span>
<span>${ICON.briefcase}${esc(featured.company)} &middot; ${esc(featured.type || 'Full-time')}</span>
<span>${ICON.calendar}Batas lamaran ${fmtDate(featured.deadline)}</span>
</div>
<p>${esc(featured.description)}</p>
<a class="btn" href="/lowongan/${esc(featured.slug)}">Lihat Detail</a>
</article>` : '';
  const body = `
<section class="hero"><div class="wrap hero-in">
<div class="hero-copy">
<span class="hero-badge">Garut &middot; Bandung &middot; Kerja dari Rumah</span>
<h1>Lowongan kerja di Garut, Bandung, dan dari rumah</h1>
<p class="lead">Info lowongan untuk lulusan SMA/SMK di wilayah Priangan dan peluang kerja dari rumah. Tautan lamaran diarahkan ke sumber resminya, melamar selalu gratis.</p>
${searchForm()}
<div class="quick">Sering dicari:
<a href="/cari?q=admin+WFH">Admin WFH</a><a href="/cari?q=SMK">Lulusan SMK</a><a href="/cari?q=kasir&wilayah=Garut">Kasir Garut</a><a href="/cari?q=operator+produksi">Operator produksi</a><a href="/cari?q=tanpa+pengalaman">Tanpa pengalaman</a></div>
</div>
${featuredCard}
</div></section>
<main class="wrap home-main" id="isi">
<div class="section-head"><h2>Lowongan Terbaru</h2><a href="/cari">Cari semua lowongan</a></div>
${filterChips('semua')}
<div class="jobs">${jobs.slice(0, 6).map(jobCard).join('') || '<div class="empty">Belum ada lowongan tayang.</div>'}</div>
${adSlot('beranda-tengah')}
${jobs.length > 6 ? `<div class="jobs">${jobs.slice(6).map(jobCard).join('')}</div>` : ''}
${adSlot('beranda-bawah')}
</main>`;
  return layout({
    title: 'KerjaPriangan. Lowongan Garut, Bandung dan WFH',
    desc: 'Portal lowongan kerja Garut, Bandung, dan kerja dari rumah untuk lulusan SMA/SMK. Terkurasi dari sumber resmi, melamar selalu gratis.',
    canonicalPath: '/', active: 'beranda', body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebSite', name: 'KerjaPriangan', url: SITE_URL + '/',
      potentialAction: { '@type': 'SearchAction', target: SITE_URL + '/cari?q={query}', 'query-input': 'required name=query' } },
  });
}

function categoryPage(key) {
  const cat = CATEGORIES[key];
  const articles = loadArticles().slice().sort((a, b) => b.date.localeCompare(a.date));
  const jobs = loadJobs().slice().sort((a, b) => a.deadline.localeCompare(b.deadline));
  let main;
  if (cat.kind === 'job') {
    const list = jobs.filter((j) => j.category === cat.match);
    main = `<div class="section-head"><h2>Lowongan ${esc(cat.name)}</h2><span>${list.length} lowongan</span></div>
<div class="jobs">${list.map(jobCard).join('') || '<div class="empty">Belum ada lowongan di wilayah ini. Cek lagi besok.</div>'}</div>
${adSlot('kategori-' + key)}`;
  } else {
    main = `<div class="section-head"><h2>Semua panduan karier</h2><span>${articles.length} artikel</span></div>
<div class="articles">${articles.map(articleCard).join('')}</div>
${adSlot('kategori-karier')}`;
  }
  const body = `<div class="wrap page-head">
<div class="breadcrumb"><a href="/">Beranda</a> &nbsp;/&nbsp; ${esc(cat.name)}</div>
<h1>${esc(cat.title)}</h1><p class="lead">${esc(cat.desc)}</p>${cat.kind === 'job' ? searchForm('', cat.match) + filterChips(key) : ''}
</div>
<main class="wrap layout" id="isi"><div>${main}</div>${sidebar(articles, jobs)}</main>`;
  return layout({ title: `${cat.title}. KerjaPriangan`, desc: cat.desc, canonicalPath: '/kategori/' + key, active: key, body });
}

function jobPage(slug) {
  const jobs = loadJobs();
  const job = jobs.find((j) => j.slug === slug);
  if (!job) return null;
  const articles = loadArticles().slice().sort((a, b) => b.date.localeCompare(a.date));
  const related = jobs.filter((j) => j.category === job.category && j.slug !== slug).slice(0, 3);
  const body = `<div class="wrap breadcrumb"><a href="/">Beranda</a> &nbsp;/&nbsp; <a href="/kategori/${esc(job.category.toLowerCase())}">${esc(job.category)}</a> &nbsp;/&nbsp; ${esc(job.title)}</div>
<main class="wrap layout article-wrap" id="isi"><div>
<article class="article">
<span class="badge">${esc(job.category)}</span> <span class="badge blue">${esc(job.education || 'SMA/SMK')}</span>${job.example ? ' <span class="badge example-tag">Contoh data</span>' : ''}
<h1>${esc(job.title)}</h1>
<p class="lead">${esc(job.company)}.</p>
<div class="byline"><span>Sumber: <b>${esc(job.source)}</b></span><span>Diposting ${fmtDate(job.posted)}</span><span>Batas lamaran ${fmtDate(job.deadline)}</span></div>
${job.example ? '<div class="warn"><p><b>Ini contoh data untuk latihan tampilan portal.</b> Lowongan ini bukan lowongan aktif. Untuk melamar sungguhan, buka sumber resmi di tombol bawah dan cari posisi yang sedang dibuka.</p></div>' : ''}
<div class="job-detail-meta">
<div>Lokasi<b>${esc(job.location)}</b></div>
<div>Tipe kerja<b>${esc(job.type || 'Full-time')}</b></div>
<div>Pendidikan<b>${esc(job.education || 'SMA/SMK')}</b></div>
<div>Pengalaman<b>${esc(job.experience || 'Tidak disebutkan')}</b></div>
</div>
<h2>Tentang posisi ini</h2>
<p>${esc(job.description)}</p>
<h2>Kualifikasi</h2>
<ul>${(job.requirements || []).map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
${adSlot('lowongan-tengah')}
<h2>Cara melamar</h2>
<p>Lamaran dikirim lewat sumber resminya, bukan lewat KerjaPriangan. Kami tidak menerima berkas lamaran dan tidak pernah meminta uang dalam bentuk apa pun. Jika ada pihak yang mengatasnamakan lowongan ini lalu meminta transfer, itu penipuan.</p>
<div class="apply-row"><a class="btn" href="${esc(job.sourceUrl)}" target="_blank" rel="noopener nofollow">Lamar di sumber resmi</a>
<a class="btn secondary" href="/anti-penipuan">Cek tanda lowongan palsu</a></div>
<div class="source"><b>Sumber resmi:</b> ${esc(job.source)}. KerjaPriangan merangkum info lowongan dengan kata sendiri dan mengarahkan pelamar ke laman aslinya. Jadwal dan syarat dapat berubah mengikuti pengumuman perusahaan.</div>
</article>
${related.length ? `<div class="section-head" style="margin-top:30px"><h2>Lowongan ${esc(job.category)} lainnya</h2></div><div class="jobs">${related.map(jobCard).join('')}</div>` : ''}
</div>
${sidebar(articles, jobs)}
</main>`;
  return layout({
    title: `${job.title} di ${job.location}. KerjaPriangan`,
    desc: `${job.title}, ${job.company}, ${job.location}. Batas lamaran ${fmtDate(job.deadline)}. Lamar lewat sumber resmi, gratis.`,
    canonicalPath: '/lowongan/' + job.slug, active: job.category.toLowerCase(), body,
  });
}

function articleBodyHtml(blocks) {
  return (blocks || []).map((b) => {
    let html = '';
    if (b.h) html += `<h2>${esc(b.h)}</h2>`;
    for (const p of b.p || []) html += `<p>${esc(p)}</p>`;
    if (b.list && b.list.length) html += `<ul>${b.list.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
    return html;
  }).join('\n');
}

function articlePage(slug) {
  const articles = loadArticles().slice().sort((a, b) => b.date.localeCompare(a.date));
  const a = articles.find((x) => x.slug === slug);
  if (!a) return null;
  const jobs = loadJobs();
  const related = articles.filter((x) => x.slug !== slug && x.category === a.category).concat(articles.filter((x) => x.slug !== slug && x.category !== a.category)).slice(0, 4);
  const blocks = a.body || [];
  const half = Math.ceil(blocks.length / 2);
  const body = `<div class="wrap breadcrumb"><a href="/">Beranda</a> &nbsp;/&nbsp; <a href="/kategori/karier">Karier</a>${a.category !== 'Karier' ? ' &nbsp;/&nbsp; ' + esc(a.category) : ''}</div>
<main class="wrap layout article-wrap" id="isi"><div>
<article class="article">
<span class="badge">${esc(a.category)}</span>
<h1>${esc(a.title)}</h1>
<p class="lead">${esc(a.excerpt)}</p>
<div class="byline"><span>Oleh <b>Redaksi KerjaPriangan</b></span><span>${fmtDate(a.date)} • ${esc(a.readMinutes || 5)} menit baca</span></div>
${a.summary ? `<div class="cover"><small>Ringkasan</small><strong>${esc(a.summary)}</strong></div>` : ''}
${articleBodyHtml(blocks.slice(0, half))}
${adSlot('artikel-tengah')}
${articleBodyHtml(blocks.slice(half))}
<div class="warn"><p><b>Ingat:</b> melamar kerja selalu gratis. Perusahaan resmi tidak meminta biaya administrasi, deposit, atau uang pelatihan sebelum Anda diterima bekerja.</p></div>
<div class="tags">${(a.tags || []).map((t) => `<span>${esc(t)}</span>`).join('')}</div>
</article>
<div class="section-head" style="margin-top:30px"><h2>Artikel terkait</h2></div>
<div class="articles">${related.map(articleCard).join('')}</div>
</div>
${sidebar(articles, jobs)}
</main>`;
  return layout({
    title: `${a.title}. KerjaPriangan`, desc: a.excerpt, canonicalPath: '/artikel/' + a.slug, active: 'karier', body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.excerpt,
      datePublished: a.date, author: { '@type': 'Organization', name: 'Redaksi KerjaPriangan' },
      publisher: { '@type': 'Organization', name: 'KerjaPriangan' }, mainEntityOfPage: SITE_URL + '/artikel/' + a.slug },
  });
}

function searchPage(q, wilayah) {
  const articles = loadArticles().slice().sort((a, b) => b.date.localeCompare(a.date));
  const jobs = loadJobs().slice().sort((a, b) => a.deadline.localeCompare(b.deadline));
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const match = (text) => terms.every((t) => text.toLowerCase().includes(t));
  const foundJobs = jobs.filter((j) => (!wilayah || j.category === wilayah) &&
    match([j.title, j.company, j.location, j.category, j.education, j.experience, j.description, (j.requirements || []).join(' ')].join(' ')));
  const total = foundJobs.length;
  const body = `<div class="wrap page-head">
<div class="breadcrumb"><a href="/">Beranda</a> &nbsp;/&nbsp; Pencarian</div>
<h1>Cari lowongan</h1>
${searchForm(q, wilayah)}
</div>
<main class="wrap layout" id="isi"><div>
<p class="search-summary">${q || wilayah ? `${total} hasil untuk "${esc(q || 'semua')}"${wilayah ? ' di ' + esc(wilayah) : ''}.` : 'Ketik kata kunci, misalnya admin, kasir, atau operator.'}</p>
${foundJobs.length ? `<div class="section-head"><h2>Lowongan</h2><span>${foundJobs.length} hasil</span></div><div class="jobs">${foundJobs.map(jobCard).join('')}</div>` : ''}
${total === 0 && (q || wilayah) ? '<div class="empty">Tidak ada hasil. Coba kata yang lebih umum, misalnya "admin" atau "SMK", atau kosongkan pilihan wilayah.</div>' : ''}
${adSlot('pencarian')}
</div>
${sidebar(articles, jobs)}
</main>`;
  return layout({ title: `Hasil pencarian "${q}". KerjaPriangan`, desc: 'Cari lowongan Garut, Bandung, dan WFH di KerjaPriangan.', canonicalPath: '/cari', active: 'cari', body });
}

const STATIC_PAGES = {
  tentang: {
    title: 'Tentang KerjaPriangan', active: 'tentang',
    desc: 'KerjaPriangan adalah portal info lowongan dan panduan karier untuk Garut, Bandung, dan peluang kerja dari rumah.',
    html: `<h1>Tentang KerjaPriangan</h1>
<p>KerjaPriangan adalah portal info lowongan dan panduan karier untuk wilayah Priangan, terutama Garut dan Bandung, ditambah peluang kerja dari rumah untuk pencari kerja di seluruh Indonesia. Fokus kami lulusan SMA dan SMK yang baru mulai bekerja atau sedang mencari pekerjaan yang lebih baik.</p>
<h2>Cara kami bekerja</h2>
<p>Lowongan yang kami tayangkan dikurasi dari sumber resmi, seperti Karirhub Kementerian Ketenagakerjaan, Nyari Gawe Pemerintah Provinsi Jawa Barat, BIMMA Dinas Ketenagakerjaan Kota Bandung, dan laman karier perusahaan. Ringkasannya kami tulis dengan kata sendiri. Tombol melamar selalu mengarah ke laman resmi perusahaan atau layanan pemerintah, bukan ke formulir kami.</p>
<p>Sebagian besar isi portal ini adalah artikel panduan yang kami tulis sendiri: cara melamar lewat jalur resmi, membuat CV, menghadapi wawancara, memahami gaji dan tunjangan, sampai mengenali lowongan palsu.</p>
<h2>Prinsip kami</h2>
<ul>
<li>Melamar kerja selalu gratis. Kami tidak pernah meminta uang, deposit, atau biaya administrasi.</li>
<li>Kami tidak menerima dan tidak meneruskan berkas lamaran. Data pelamar tidak melewati portal ini.</li>
<li>Lowongan yang terbukti palsu kami turunkan pada hari yang sama setelah laporan terverifikasi.</li>
<li>Lowongan contoh untuk keperluan tampilan selalu kami tandai dengan label Contoh.</li>
</ul>
<h2>Hubungi kami</h2>
<p>Pertanyaan, koreksi, dan laporan penipuan dapat dikirim lewat halaman <a href="/kontak">kontak</a>.</p>`,
  },
  kontak: {
    title: 'Kontak dan redaksi', active: 'kontak',
    desc: 'Hubungi redaksi KerjaPriangan untuk koreksi, kirim info lowongan resmi, atau melaporkan penipuan lowongan.',
    html: `<h1>Kontak dan redaksi</h1>
<p>Redaksi KerjaPriangan menerima tiga jenis pesan: koreksi isi artikel, info lowongan dari perusahaan, dan laporan penipuan.</p>
<h2>Kirim info lowongan</h2>
<p>Perusahaan yang ingin lowongannya ditayangkan dapat mengirim nama perusahaan, posisi, lokasi, kualifikasi, batas lamaran, dan tautan laman karier resmi. Kami hanya menayangkan lowongan yang tautan lamarannya mengarah ke laman resmi perusahaan atau layanan pemerintah. Penayangan lowongan tidak dipungut biaya.</p>
<h2>Laporkan penipuan</h2>
<p>Jika Anda menemukan lowongan yang meminta uang, atau ada pihak yang mengatasnamakan KerjaPriangan untuk meminta transfer, segera laporkan. Sertakan tautan lowongan, tangkapan layar percakapan, dan nomor yang menghubungi Anda. Jangan mentransfer uang apa pun.</p>
<h2>Alamat email redaksi</h2>
<p>Alamat email resmi redaksi akan diumumkan di halaman ini setelah domain portal aktif. Selama masa uji lokal, halaman ini adalah contoh tampilan dan belum menerima pesan.</p>
<div class="warn"><p><b>Waspada:</b> redaksi KerjaPriangan tidak pernah menghubungi pencari kerja untuk menawarkan posisi dengan imbalan uang. Jika ada yang melakukannya, itu penipuan.</p></div>`,
  },
  privasi: {
    title: 'Kebijakan privasi', active: 'privasi',
    desc: 'Kebijakan privasi KerjaPriangan: data apa yang dikumpulkan, cookie iklan, dan hak pengunjung.',
    html: `<h1>Kebijakan privasi</h1>
<p>Halaman ini menjelaskan data yang diproses KerjaPriangan saat Anda mengunjungi portal ini.</p>
<h2>Data yang kami kumpulkan</h2>
<p>Kami tidak menyediakan formulir lamaran dan tidak meminta data pribadi seperti KTP, nomor rekening, atau kata sandi. Server mencatat data teknis standar, seperti alamat IP, jenis peramban, dan halaman yang dibuka, untuk keamanan dan statistik kunjungan.</p>
<h2>Cookie dan iklan</h2>
<p>Portal ini direncanakan menampilkan iklan Google AdSense. Google dan mitra iklannya dapat memakai cookie untuk menampilkan iklan berdasarkan kunjungan Anda ke situs ini dan situs lain. Anda dapat menonaktifkan iklan personal lewat pengaturan iklan Google di akun Anda. Pengunjung dari wilayah yang mewajibkan persetujuan cookie akan melihat pemberitahuan persetujuan sebelum cookie iklan dipakai.</p>
<h2>Tautan ke situs lain</h2>
<p>Tombol melamar mengarah ke situs resmi perusahaan atau layanan pemerintah. Kebijakan privasi situs tujuan berlaku sejak Anda meninggalkan portal ini.</p>
<h2>Hak Anda</h2>
<p>Anda dapat meminta penjelasan atau penghapusan data teknis yang berkaitan dengan kunjungan Anda lewat halaman <a href="/kontak">kontak</a>. Kebijakan ini dapat diperbarui. Perubahan penting akan diumumkan di halaman ini.</p>`,
  },
  disclaimer: {
    title: 'Disclaimer', active: 'disclaimer',
    desc: 'Disclaimer KerjaPriangan: batas tanggung jawab atas info lowongan dan artikel panduan.',
    html: `<h1>Disclaimer</h1>
<p>KerjaPriangan adalah portal informasi. Kami bukan perusahaan perekrut, bukan agen penyalur tenaga kerja, dan tidak berafiliasi dengan perusahaan atau instansi yang lowongannya kami rangkum, kecuali dinyatakan lain.</p>
<h2>Info lowongan</h2>
<p>Ringkas lowongan kami tulis berdasarkan sumber resmi pada tanggal penayangan. Syarat, jadwal, dan ketersediaan posisi dapat berubah atau ditutup sewaktu-waktu oleh perusahaan tanpa pemberitahuan kepada kami. Keputusan menerima atau menolak pelamar sepenuhnya berada di tangan perusahaan.</p>
<p>Lowongan berlabel Contoh adalah data latihan untuk tampilan portal. Lowongan contoh bukan lowongan aktif dan tidak dapat dilamar.</p>
<h2>Artikel panduan</h2>
<p>Artikel karier di portal ini bersifat informasi umum, bukan nasihat hukum atau keuangan. Untuk aturan resmi ketenagakerjaan, upah minimum, dan jaminan sosial, rujuk pengumuman pemerintah dan Dinas Ketenagakerjaan setempat.</p>
<h2>Penipuan</h2>
<p>Kami tidak pernah meminta uang dari pencari kerja. Kerugian akibat transfer ke pihak penipu yang mengatasnamakan perusahaan atau portal ini berada di luar tanggung jawab kami, tetapi setiap laporan akan kami tindaklanjuti dengan menurunkan tayangan terkait dan mengumumkan peringatan.</p>`,
  },
  'anti-penipuan': {
    title: 'Anti penipuan lowongan', active: 'anti-penipuan',
    desc: 'Cara mengenali lowongan palsu: permintaan uang, deposit, dan pola penipuan yang menyasar pencari kerja.',
    html: `<h1>Anti penipuan lowongan</h1>
<p>Penipuan lowongan menyasar orang yang sedang butuh pekerjaan. Polanya hampir selalu sama: Anda diminta membayar lebih dulu dengan alasan yang terdengar resmi.</p>
<h2>Tanda lowongan palsu</h2>
<ul>
<li>Diminta transfer untuk biaya administrasi, deposit seragam, uang pelatihan, atau biaya medical check up ke rekening pribadi.</li>
<li>Langsung diterima tanpa wawancara, lalu diminta membayar untuk "mengamankan posisi".</li>
<li>Gaji jauh di atas upah minimum setempat untuk pekerjaan tanpa syarat khusus.</li>
<li>Kontak hanya nomor WhatsApp pribadi, tanpa email perusahaan dan tanpa alamat kantor yang bisa dicek.</li>
<li>Diminta mengirim foto KTP, kartu keluarga, buku tabungan, atau kode OTP sebelum ada proses seleksi yang jelas.</li>
</ul>
<h2>Yang dilakukan perusahaan resmi</h2>
<p>Perusahaan resmi mengumumkan lowongan lewat laman karier atau layanan pemerintah seperti Karirhub dan Nyari Gawe. Prosesnya ada seleksi berkas dan wawancara. Biaya rekrutmen ditanggung perusahaan, bukan pelamar. Medical check up, bila ada, dilakukan di fasilitas kesehatan yang ditunjuk dan dibayar perusahaan atau dipotong secara transparan setelah Anda diterima, bukan ditransfer ke rekening pribadi di awal.</p>
<h2>Jika Anda sudah terlanjur transfer</h2>
<ul>
<li>Simpan bukti transfer, nomor rekening tujuan, dan tangkapan layar percakapan.</li>
<li>Hubungi bank Anda secepatnya dan minta pemblokiran rekening tujuan.</li>
<li>Lapor ke kepolisian dan ke layanan aduan penipuan daring pemerintah.</li>
<li>Kirim laporan juga ke redaksi lewat halaman <a href="/kontak">kontak</a> agar lowongannya kami turunkan dan kami umumkan.</li>
</ul>
<div class="warn"><p><b>Aturan sederhana:</b> kalau diminta uang sebelum diterima bekerja, berhenti. Tidak ada pengecualian.</p></div>`,
  },
};

function staticPage(key) {
  const p = STATIC_PAGES[key];
  const articles = loadArticles().slice().sort((a, b) => b.date.localeCompare(a.date));
  const jobs = loadJobs();
  const body = `<div class="wrap breadcrumb"><a href="/">Beranda</a> &nbsp;/&nbsp; ${esc(p.title)}</div>
<main class="wrap layout article-wrap" id="isi"><div><div class="simple-page">${p.html}</div>${adSlot('halaman-' + key)}</div>
${sidebar(articles, jobs)}</main>`;
  return layout({ title: p.title + '. KerjaPriangan', desc: p.desc, canonicalPath: '/' + key, active: p.active, body });
}

function notFoundPage() {
  const body = `<main class="wrap layout" id="isi"><div><div class="simple-page">
<h1>Halaman tidak ditemukan</h1>
<p>Halaman yang Anda cari sudah dipindah atau lowongannya sudah ditutup. Coba cari lewat kotak pencarian, atau kembali ke beranda.</p>
${searchForm()}
<p style="margin-top:18px"><a class="btn" href="/">Kembali ke beranda</a></p>
</div></div>${sidebar(loadArticles(), loadJobs())}</main>`;
  return layout({ title: 'Halaman tidak ditemukan. KerjaPriangan', desc: 'Halaman tidak ditemukan di KerjaPriangan.', canonicalPath: '/404', active: '', body });
}

const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

function adminPage() {
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Admin KerjaPriangan</title><meta name="robots" content="noindex,nofollow"><link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Outfit:wght@600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css?v=${ASSET_V}"></head>
<body>
<header class="site"><div class="wrap header-in">${logoLockup()}<div class="header-actions"><a class="btn outline" href="/">Lihat portal</a></div></div></header>
<main class="admin-wrap">
<div class="admin-card" id="loginCard">
<h1>Masuk admin</h1>
<p style="color:#5b6b76">Masukkan PIN untuk menambah artikel dan lowongan.</p>
<div class="msg" id="loginMsg" role="alert"></div>
<form id="loginForm">
<div class="field"><label for="pin">PIN admin</label>
<div class="pin-row">
<input type="password" id="pin" name="pin" autocomplete="current-password" inputmode="numeric" required>
<button type="button" class="eye-btn" id="eyeBtn" aria-label="Tampilkan PIN">${EYE}</button>
</div></div>
<button class="btn" type="submit" style="width:100%">Masuk</button>
</form>
</div>

<div id="panel" hidden>
<div class="msg" id="panelMsg" role="alert"></div>
<div class="admin-card">
<h2>Tambah konten</h2>
<div class="tabs">
<button type="button" class="tab-btn active" data-tab="artikel">Artikel</button>
<button type="button" class="tab-btn" data-tab="lowongan">Lowongan</button>
<button type="button" class="tab-btn" data-tab="daftar">Daftar konten</button>
</div>

<form id="articleForm">
<div class="field"><label for="aTitle">Judul artikel</label><input id="aTitle" required maxlength="140"></div>
<div class="grid2">
<div class="field"><label for="aCategory">Kategori</label>
<select id="aCategory"><option>Karier</option><option>WFH</option><option>Panduan CV</option><option>Anti Penipuan</option></select></div>
<div class="field"><label for="aTags">Tag, pisahkan koma</label><input id="aTags" placeholder="CV, lulusan SMK, Garut"></div>
</div>
<div class="field"><label for="aExcerpt">Ringkasan pendek untuk kartu dan hasil pencarian</label><textarea id="aExcerpt" required maxlength="300" style="min-height:70px"></textarea></div>
<div class="field"><label for="aSummary">Kotak ringkasan di awal artikel</label><input id="aSummary" maxlength="220"></div>
<div class="field"><label for="aBody">Isi artikel</label>
<textarea id="aBody" required style="min-height:260px" placeholder="## Judul bagian&#10;Paragraf pertama.&#10;&#10;Paragraf kedua.&#10;&#10;- Butir daftar&#10;- Butir berikutnya"></textarea>
<div class="hint">Baris diawali ## menjadi judul bagian. Baris diawali - menjadi daftar. Baris kosong memisah paragraf.</div></div>
<button class="btn" type="submit">Terbitkan artikel</button>
</form>

<form id="jobForm" hidden>
<div class="field"><label for="jTitle">Judul posisi</label><input id="jTitle" required maxlength="120" placeholder="Staf Administrasi Toko"></div>
<div class="grid2">
<div class="field"><label for="jCompany">Perusahaan</label><input id="jCompany" required maxlength="120"></div>
<div class="field"><label for="jCategory">Wilayah</label>
<select id="jCategory"><option>Garut</option><option>Bandung</option><option>WFH</option></select></div>
</div>
<div class="grid2">
<div class="field"><label for="jLocation">Lokasi</label><input id="jLocation" required maxlength="80" placeholder="Garut Kota"></div>
<div class="field"><label for="jType">Tipe kerja</label>
<select id="jType"><option>Full-time</option><option>Part-time</option><option>Shift</option><option>Kontrak</option><option>Magang</option></select></div>
</div>
<div class="grid2">
<div class="field"><label for="jEducation">Pendidikan</label><input id="jEducation" value="SMA/SMK" maxlength="40"></div>
<div class="field"><label for="jExperience">Pengalaman</label><input id="jExperience" value="Tanpa pengalaman" maxlength="60"></div>
</div>
<div class="grid2">
<div class="field"><label for="jDeadline">Batas lamaran</label><input id="jDeadline" type="date" required></div>
<div class="field"><label for="jSource">Nama sumber resmi</label><input id="jSource" required maxlength="80" placeholder="Karirhub Kemnaker"></div>
</div>
<div class="field"><label for="jSourceUrl">Tautan sumber resmi (https)</label><input id="jSourceUrl" type="url" required placeholder="https://kemnaker.go.id/"></div>
<div class="field"><label for="jDescription">Deskripsi, tulis dengan kata sendiri</label><textarea id="jDescription" required maxlength="900" style="min-height:100px"></textarea></div>
<div class="field"><label for="jRequirements">Kualifikasi, satu butir per baris</label><textarea id="jRequirements" required style="min-height:110px"></textarea></div>
<div class="field"><label><input type="checkbox" id="jExample" style="width:auto"> Tandai sebagai contoh data (bukan lowongan aktif)</label></div>
<button class="btn" type="submit">Terbitkan lowongan</button>
</form>

<div id="listBox" hidden>
<h2 style="margin-top:6px">Artikel</h2><ul class="admin-list" id="articleList"></ul>
<h2 style="margin-top:22px">Lowongan</h2><ul class="admin-list" id="jobList"></ul>
</div>
</div>
<p style="text-align:center"><button type="button" class="del-btn" id="logoutBtn">Keluar admin</button></p>
</div>
</main>
<script>
var EYE = ${JSON.stringify(EYE)}, EYE_OFF = ${JSON.stringify(EYE_OFF)};
function $(id){return document.getElementById(id)}
function showMsg(id, text, ok){var m=$(id);m.textContent=text;m.className='msg '+(ok?'ok':'err')}
$('eyeBtn').addEventListener('click', function(){
  var pin=$('pin'), show=pin.type==='password';
  pin.type=show?'text':'password';
  this.innerHTML=show?EYE_OFF:EYE;
  this.setAttribute('aria-label', show?'Sembunyikan PIN':'Tampilkan PIN');
  pin.focus();
});
async function api(path, opts){
  var r=await fetch(path, Object.assign({headers:{'Content-Type':'application/json'}}, opts||{}));
  var data=await r.json().catch(function(){return{}});
  if(!r.ok) throw new Error(data.error||'Permintaan gagal');
  return data;
}
async function refreshLists(){
  var data=await api('/api/admin/content');
  $('articleList').innerHTML=data.articles.map(function(a){
    return '<li><div><a href="/artikel/'+a.slug+'" target="_blank">'+a.title+'</a><small>'+a.category+' - '+a.date+'</small></div>'+
    '<button type="button" class="del-btn" data-del-article="'+a.slug+'">Hapus</button></li>'}).join('')||'<li>Belum ada artikel.</li>';
  $('jobList').innerHTML=data.jobs.map(function(j){
    return '<li><div><a href="/lowongan/'+j.slug+'" target="_blank">'+j.title+'</a><small>'+j.category+' - batas '+j.deadline+(j.example?' - contoh':'')+'</small></div>'+
    '<button type="button" class="del-btn" data-del-job="'+j.slug+'">Hapus</button></li>'}).join('')||'<li>Belum ada lowongan.</li>';
}
function enterPanel(){
  $('loginCard').hidden=true;$('panel').hidden=false;
  refreshLists().catch(function(e){showMsg('panelMsg',e.message,false)});
}
$('loginForm').addEventListener('submit', async function(e){
  e.preventDefault();
  try{ await api('/api/admin/login',{method:'POST',body:JSON.stringify({pin:$('pin').value})}); enterPanel(); }
  catch(err){ showMsg('loginMsg',err.message,false); }
});
document.querySelectorAll('.tab-btn').forEach(function(btn){
  btn.addEventListener('click', function(){
    document.querySelectorAll('.tab-btn').forEach(function(b){b.classList.remove('active')});
    btn.classList.add('active');
    $('articleForm').hidden=btn.dataset.tab!=='artikel';
    $('jobForm').hidden=btn.dataset.tab!=='lowongan';
    $('listBox').hidden=btn.dataset.tab!=='daftar';
  });
});
$('articleForm').addEventListener('submit', async function(e){
  e.preventDefault();
  try{
    var r=await api('/api/admin/articles',{method:'POST',body:JSON.stringify({
      title:$('aTitle').value, category:$('aCategory').value, tags:$('aTags').value,
      excerpt:$('aExcerpt').value, summary:$('aSummary').value, body:$('aBody').value})});
    showMsg('panelMsg','Artikel terbit: /artikel/'+r.slug,true);
    this.reset(); refreshLists();
  }catch(err){ showMsg('panelMsg',err.message,false); }
});
$('jobForm').addEventListener('submit', async function(e){
  e.preventDefault();
  try{
    var r=await api('/api/admin/jobs',{method:'POST',body:JSON.stringify({
      title:$('jTitle').value, company:$('jCompany').value, category:$('jCategory').value,
      location:$('jLocation').value, type:$('jType').value, education:$('jEducation').value,
      experience:$('jExperience').value, deadline:$('jDeadline').value, source:$('jSource').value,
      sourceUrl:$('jSourceUrl').value, description:$('jDescription').value,
      requirements:$('jRequirements').value, example:$('jExample').checked})});
    showMsg('panelMsg','Lowongan terbit: /lowongan/'+r.slug,true);
    this.reset(); refreshLists();
  }catch(err){ showMsg('panelMsg',err.message,false); }
});
document.addEventListener('click', async function(e){
  var a=e.target.getAttribute('data-del-article'), j=e.target.getAttribute('data-del-job');
  if(!a && !j) return;
  if(!confirm('Hapus konten ini?')) return;
  try{
    await api(a?'/api/admin/articles/'+a:'/api/admin/jobs/'+j,{method:'DELETE'});
    showMsg('panelMsg','Konten dihapus.',true); refreshLists();
  }catch(err){ showMsg('panelMsg',err.message,false); }
});
$('logoutBtn').addEventListener('click', async function(){
  await api('/api/admin/logout',{method:'POST',body:'{}'}).catch(function(){});
  location.reload();
});
api('/api/admin/me').then(function(d){ if(d.admin) enterPanel(); }).catch(function(){});
</script>
</body></html>`;
}

// ---- API admin ----
function sessionToken() {
  return crypto.createHmac('sha256', SESSION_SECRET).update('admin-session').digest('hex');
}
function isAdmin(req) {
  const cookie = req.headers.cookie || '';
  const found = cookie.split(';').map((s) => s.trim()).find((s) => s.startsWith('kp_admin='));
  if (!found) return false;
  const value = found.slice('kp_admin='.length);
  const expected = sessionToken();
  return value.length === expected.length && crypto.timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}
const loginAttempts = new Map();
function loginBlocked(ip) {
  const rec = loginAttempts.get(ip);
  return rec && rec.count >= 8 && Date.now() - rec.first < 15 * 60 * 1000;
}
function noteLoginFail(ip) {
  const rec = loginAttempts.get(ip);
  if (!rec || Date.now() - rec.first >= 15 * 60 * 1000) loginAttempts.set(ip, { count: 1, first: Date.now() });
  else rec.count += 1;
}

function parseArticleBody(text) {
  const blocks = [];
  let current = { h: '', p: [], list: [] };
  const flush = () => { if (current.h || current.p.length || current.list.length) blocks.push(current); current = { h: '', p: [], list: [] }; };
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('## ')) { flush(); current.h = line.slice(3).trim(); }
    else if (line.startsWith('- ')) current.list.push(line.slice(2).trim());
    else current.p.push(line);
  }
  flush();
  return blocks;
}

function uniqueSlug(base, existing) {
  let slug = base, n = 2;
  while (existing.some((x) => x.slug === slug)) slug = `${base}-${n++}`;
  return slug;
}

function sendJson(res, status, obj, extraHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 200000) { reject(new Error('Data terlalu besar')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('Format data tidak valid')); } });
    req.on('error', reject);
  });
}

async function handleApi(req, res, url) {
  const ip = req.socket.remoteAddress || 'local';
  if (url.pathname === '/api/admin/login' && req.method === 'POST') {
    if (loginBlocked(ip)) return sendJson(res, 429, { error: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.' });
    const body = await readBody(req);
    const pin = String(body.pin || '');
    const ok = pin.length === ADMIN_PIN.length && crypto.timingSafeEqual(Buffer.from(pin), Buffer.from(ADMIN_PIN));
    if (!ok) { noteLoginFail(ip); return sendJson(res, 401, { error: 'PIN salah.' }); }
    loginAttempts.delete(ip);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': `kp_admin=${sessionToken()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });
  }
  if (url.pathname === '/api/admin/logout' && req.method === 'POST') {
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': 'kp_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
  }
  if (url.pathname === '/api/admin/me') return sendJson(res, 200, { admin: isAdmin(req) });
  if (!isAdmin(req)) return sendJson(res, 401, { error: 'Sesi admin berakhir. Masuk lagi dengan PIN.' });

  if (url.pathname === '/api/admin/content' && req.method === 'GET') {
    return sendJson(res, 200, { articles: loadArticles(), jobs: loadJobs() });
  }
  if (url.pathname === '/api/admin/articles' && req.method === 'POST') {
    const b = await readBody(req);
    const title = String(b.title || '').trim();
    const excerpt = String(b.excerpt || '').trim();
    const blocks = parseArticleBody(b.body);
    if (!title || !excerpt || !blocks.length) return sendJson(res, 400, { error: 'Judul, ringkasan, dan isi artikel wajib diisi.' });
    const words = blocks.reduce((n, x) => n + (x.p.join(' ') + ' ' + x.list.join(' ')).split(/\s+/).filter(Boolean).length, 0);
    const articles = loadArticles();
    const article = {
      slug: uniqueSlug(slugify(title), articles), title,
      category: ['Karier', 'WFH', 'Panduan CV', 'Anti Penipuan'].includes(b.category) ? b.category : 'Karier',
      excerpt, summary: String(b.summary || '').trim(),
      date: new Date().toISOString().slice(0, 10),
      readMinutes: Math.max(1, Math.round(words / 180)),
      tags: String(b.tags || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8),
      body: blocks,
    };
    articles.unshift(article);
    writeJson('articles.json', articles);
    return sendJson(res, 201, { ok: true, slug: article.slug });
  }
  if (url.pathname === '/api/admin/jobs' && req.method === 'POST') {
    const b = await readBody(req);
    const title = String(b.title || '').trim();
    const company = String(b.company || '').trim();
    const sourceUrl = String(b.sourceUrl || '').trim();
    if (!title || !company || !b.deadline || !/^https:\/\//.test(sourceUrl)) {
      return sendJson(res, 400, { error: 'Judul, perusahaan, batas lamaran, dan tautan https sumber resmi wajib diisi.' });
    }
    const jobs = loadJobs();
    const job = {
      slug: uniqueSlug(slugify(`${title}-${b.location || b.category || ''}`), jobs), title, company,
      category: ['Garut', 'Bandung', 'WFH'].includes(b.category) ? b.category : 'Garut',
      location: String(b.location || '').trim(), type: String(b.type || 'Full-time').trim(),
      education: String(b.education || 'SMA/SMK').trim(), experience: String(b.experience || '').trim(),
      deadline: String(b.deadline), posted: new Date().toISOString().slice(0, 10),
      source: String(b.source || '').trim(), sourceUrl,
      description: String(b.description || '').trim(),
      requirements: String(b.requirements || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, 12),
      example: Boolean(b.example),
    };
    jobs.unshift(job);
    writeJson('jobs.json', jobs);
    return sendJson(res, 201, { ok: true, slug: job.slug });
  }
  const delArticle = url.pathname.match(/^\/api\/admin\/articles\/([a-z0-9-]+)$/);
  if (delArticle && req.method === 'DELETE') {
    writeJson('articles.json', loadArticles().filter((a) => a.slug !== delArticle[1]));
    return sendJson(res, 200, { ok: true });
  }
  const delJob = url.pathname.match(/^\/api\/admin\/jobs\/([a-z0-9-]+)$/);
  if (delJob && req.method === 'DELETE') {
    writeJson('jobs.json', loadJobs().filter((j) => j.slug !== delJob[1]));
    return sendJson(res, 200, { ok: true });
  }
  return sendJson(res, 404, { error: 'Endpoint tidak ditemukan.' });
}

function sitemap() {
  const urls = ['/', '/kategori/garut', '/kategori/bandung', '/kategori/wfh', '/kategori/karier',
    '/tentang', '/kontak', '/privasi', '/disclaimer', '/anti-penipuan'];
  const entries = urls.map((u) => ({ loc: SITE_URL + u }));
  for (const a of loadArticles()) entries.push({ loc: `${SITE_URL}/artikel/${a.slug}`, lastmod: a.date });
  for (const j of loadJobs()) entries.push({ loc: `${SITE_URL}/lowongan/${j.slug}`, lastmod: j.posted });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    entries.map((e) => `<url><loc>${esc(e.loc)}</loc>${e.lastmod ? `<lastmod>${esc(e.lastmod)}</lastmod>` : ''}</url>`).join('\n') +
    '\n</urlset>\n';
}

const requestHandler = async (req, res) => {
  if (!process.env.SITE_URL && req.headers.host) {
    const proto = req.headers['x-forwarded-proto'] || 'http';
    SITE_URL = `${proto}://${req.headers.host}`;
  }
  const url = new URL(req.url, 'http://localhost');
  const sendHtml = (status, html) => {
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', ...(PREVIEW_NOINDEX ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}) });
    res.end(html);
  };
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendHtml(405, notFoundPage());
    if (['/logo.svg', '/logo-putih.svg', '/favicon.svg'].includes(url.pathname)) {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
      return res.end(fs.readFileSync(path.join(ROOT, 'public', url.pathname.slice(1))));
    }
    if (url.pathname === '/style.css') {
      res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
      return res.end(fs.readFileSync(path.join(ROOT, 'public', 'style.css')));
    }
    if (url.pathname === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(PREVIEW_NOINDEX ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${SITE_URL}/sitemap.xml\n`);
    }
    if (url.pathname === '/sitemap.xml') {
      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
      return res.end(sitemap());
    }
    if (url.pathname === '/ads.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('# Ganti baris ini dengan baris ads.txt dari akun Google AdSense setelah disetujui.\n# Contoh format: google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0\n');
    }
    if (url.pathname === '/') return sendHtml(200, homePage());
    const cat = url.pathname.match(/^\/kategori\/(garut|bandung|wfh|karier)$/);
    if (cat) return sendHtml(200, categoryPage(cat[1]));
    const job = url.pathname.match(/^\/lowongan\/([a-z0-9-]+)$/);
    if (job) { const html = jobPage(job[1]); return sendHtml(html ? 200 : 404, html || notFoundPage()); }
    const art = url.pathname.match(/^\/artikel\/([a-z0-9-]+)$/);
    if (art) { const html = articlePage(art[1]); return sendHtml(html ? 200 : 404, html || notFoundPage()); }
    if (url.pathname === '/cari') {
      return sendHtml(200, searchPage(url.searchParams.get('q') || '', url.searchParams.get('wilayah') || ''));
    }
    const staticKey = url.pathname.slice(1);
    if (STATIC_PAGES[staticKey]) return sendHtml(200, staticPage(staticKey));
    if (url.pathname === '/admin') return sendHtml(200, adminPage());
    return sendHtml(404, notFoundPage());
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendHtml(500, notFoundPage());
  }
};
const server = http.createServer(requestHandler);

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`KerjaPriangan jalan di http://localhost:${PORT}`);
    console.log(`Admin: http://localhost:${PORT}/admin (PIN dari ADMIN_PIN${process.env.ADMIN_PIN ? '' : ', bawaan lokal 123456, ganti sebelum deploy'})`);
  });
}
module.exports = { server, handler: requestHandler, slugify, parseArticleBody };

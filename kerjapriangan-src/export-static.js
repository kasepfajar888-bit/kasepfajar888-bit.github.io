'use strict';
/* Static export KerjaPriangan untuk GitHub Pages subpath /kerjapriangan/ (preview noindex).
   Jalankan server lokal dulu: PREVIEW_NOINDEX=1 SITE_URL=https://kasepfajar888-bit.github.io/kerjapriangan PORT=4173 node server.js
   Lalu: node export-static.js */
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:4173';
const OUT = path.join(__dirname, '..', 'deploy-pages', 'kerjapriangan');
const articles = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'articles.json'), 'utf8'));
const jobs = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'jobs.json'), 'utf8'));

const routes = [
  ['/', 'index.html'],
  ['/kategori/garut', 'kategori/garut.html'],
  ['/kategori/bandung', 'kategori/bandung.html'],
  ['/kategori/wfh', 'kategori/wfh.html'],
  ['/kategori/karier', 'kategori/karier.html'],
  ['/tentang', 'tentang.html'],
  ['/kontak', 'kontak.html'],
  ['/privasi', 'privasi.html'],
  ['/disclaimer', 'disclaimer.html'],
  ['/anti-penipuan', 'anti-penipuan.html'],
  ['/cari', 'cari.html'],
  ['/admin', 'admin.html'],
  ...articles.map((a) => [`/artikel/${a.slug}`, `artikel/${a.slug}.html`]),
  ...jobs.map((j) => [`/lowongan/${j.slug}`, `lowongan/${j.slug}.html`]),
];

function rewrite(html, file) {
  const depth = file.split('/').length - 1;
  const prefix = depth ? '../'.repeat(depth) : '';
  // href/action absolut internal -> relatif .html
  html = html.replace(/(href|action)="\/([^"]*)"/g, (m, attr, rest) => {
    if (['style.css','logo.svg','logo-putih.svg','favicon.svg'].includes(rest)) return `${attr}="${prefix}${rest}"`;
    const [p, q] = rest.split('?');
    const target = p === '' ? 'index.html' : `${p}.html`;
    return `${attr}="${prefix}${target}${q ? '?' + q : ''}"`;
  });
  // canonical/og:url dari SITE_URL subpath: tambahkan .html bila bukan root
  html = html.replace(/(https:\/\/kasepfajar888-bit\.github\.io\/kerjapriangan)(\/[^"< ]*)/g, (m, base, p) =>
    p === '/' ? base + '/' : base + p + '.html');
  return html;
}

const SEARCH_JS = `<script>
(function(){
  var params=new URLSearchParams(location.search);
  var q=(params.get('q')||'').toLowerCase(), wilayah=params.get('wilayah')||'';
  var input=document.querySelector('input[name=q]'); if(input) input.value=params.get('q')||'';
  var sel=document.querySelector('select[name=wilayah]'); if(sel) sel.value=wilayah;
  if(!q && !wilayah) return;
  fetch('data.json').then(function(r){return r.json()}).then(function(data){
    var terms=q.split(/\\s+/).filter(Boolean);
    function match(text){return terms.every(function(t){return text.toLowerCase().indexOf(t)>=0})}
    function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
    var fj=data.jobs.filter(function(j){return (!wilayah||j.category===wilayah)&&match([j.title,j.company,j.location,j.category,j.education,j.experience,j.description,(j.requirements||[]).join(' ')].join(' '))});
    var fa=wilayah?[]:data.articles.filter(function(a){return match([a.title,a.excerpt,a.category,(a.tags||[]).join(' ')].join(' '))});
    var main=document.querySelector('main.layout > div');
    var html='<p class="search-summary">'+(fj.length+fa.length)+' hasil untuk "'+esc(params.get('q')||'semua')+'"'+(wilayah?' di '+esc(wilayah):'')+'.</p>';
    if(fj.length){html+='<div class="section-head"><h2>Lowongan</h2><span>'+fj.length+' hasil</span></div><div class="jobs">'+fj.map(function(j){
      return '<article class="job"><div class="job-top"><span class="source-pill">'+esc(j.source)+'</span>'+(j.example?'<span class="badge example-tag">Contoh</span>':'')+'</div><h3><a href="lowongan/'+j.slug+'.html">'+esc(j.title)+'</a></h3><div class="company">'+esc(j.company)+'</div><div class="meta"><span>'+esc(j.location)+'</span><span>'+esc(j.type||'Full-time')+' &middot; '+esc(j.education||'SMA/SMK')+'</span><span>Batas lamaran '+esc(j.deadline)+'</span></div><div class="job-foot"><span class="badge">'+esc(j.category)+'</span><a class="job-link" href="lowongan/'+j.slug+'.html">Lihat detail</a></div></article>'}).join('')+'</div>'}
    if(fa.length){html+='<div class="section-head" style="margin-top:30px"><h2>Artikel</h2><span>'+fa.length+' hasil</span></div><div class="articles">'+fa.map(function(a){
      return '<article class="card"><div class="job-top"><span class="source-pill">'+esc(a.category)+'</span></div><h3><a href="artikel/'+a.slug+'.html">'+esc(a.title)+'</a></h3><p>'+esc(a.excerpt)+'</p><div class="meta"><span>'+esc(a.date)+'</span></div><div class="job-foot"><span></span><a class="job-link" href="artikel/'+a.slug+'.html">Baca panduan</a></div></article>'}).join('')+'</div>'}
    if(!fj.length&&!fa.length) html+='<div class="empty">Tidak ada hasil. Coba kata yang lebih umum, misalnya "admin" atau "SMK".</div>';
    main.innerHTML=html;
  });
})();
</script>`;

const ADMIN_JS = `<script>
(function(){
  var PIN='731946';
  function $(id){return document.getElementById(id)}
  var EYE=document.querySelector('#eyeBtn').innerHTML;
  $('eyeBtn').addEventListener('click',function(){
    var pin=$('pin'),show=pin.type==='password';
    pin.type=show?'text':'password';
    this.setAttribute('aria-label',show?'Sembunyikan PIN':'Tampilkan PIN');
    pin.focus();
  });
  document.querySelectorAll('.tab-btn').forEach(function(btn){
    btn.addEventListener('click',function(){
      document.querySelectorAll('.tab-btn').forEach(function(b){b.classList.remove('active')});
      btn.classList.add('active');
      $('articleForm').hidden=btn.dataset.tab!=='artikel';
      $('jobForm').hidden=btn.dataset.tab!=='lowongan';
      $('listBox').hidden=btn.dataset.tab!=='daftar';
    });
  });
  function note(e){e.preventDefault();var m=$('panelMsg');m.textContent='Preview statis: tambah/hapus konten belum tersimpan di sini. Fitur penuh aktif di server/Vercel.';m.className='msg err';window.scrollTo(0,0)}
  $('articleForm').addEventListener('submit',note);
  $('jobForm').addEventListener('submit',note);
  $('loginForm').addEventListener('submit',function(e){
    e.preventDefault();
    if($('pin').value!==PIN){var m=$('loginMsg');m.textContent='PIN salah.';m.className='msg err';return}
    $('loginCard').hidden=true;$('panel').hidden=false;
    fetch('data.json').then(function(r){return r.json()}).then(function(data){
      $('articleList').innerHTML=data.articles.map(function(a){return '<li><div><a href="artikel/'+a.slug+'.html" target="_blank">'+a.title+'</a><small>'+a.category+' - '+a.date+'</small></div></li>'}).join('');
      $('jobList').innerHTML=data.jobs.map(function(j){return '<li><div><a href="lowongan/'+j.slug+'.html" target="_blank">'+j.title+'</a><small>'+j.category+' - batas '+j.deadline+(j.example?' - contoh':'')+'</small></div></li>'}).join('');
    });
  });
  $('logoutBtn').addEventListener('click',function(){location.reload()});
})();
</script>`;

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const [route, file] of routes) {
    const res = await fetch(BASE + route);
    if (!res.ok) throw new Error(`${route} -> ${res.status}`);
    let html = rewrite(await res.text(), file);
    if (file === 'cari.html') html = html.replace('</body>', SEARCH_JS + '</body>');
    if (file === 'admin.html') {
      html = html.replace(/<script>[\s\S]*<\/script>/, ADMIN_JS);
      html = html.replace('Masukkan PIN untuk menambah artikel dan lowongan.',
        'Masukkan PIN untuk melihat panel. Preview statis: tambah/hapus konten aktif penuh di server/Vercel.');
    }
    const dest = path.join(OUT, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, html);
    console.log(file, html.length);
  }
  for (const f of ['style.css','logo.svg','logo-putih.svg','favicon.svg']) fs.copyFileSync(path.join(__dirname, 'public', f), path.join(OUT, f));
  fs.writeFileSync(path.join(OUT, 'data.json'), JSON.stringify({ articles, jobs }));
  console.log('export selesai:', routes.length, 'halaman');
})();

async function getJsonPath() {
  // ① <meta name="app-data" content="..."> を優先
  const meta = document.querySelector('meta[name="app-data"]');
  if (meta?.content) return meta.content;

  // ② <body data-json="..."> も許可
  const bodyPath = document.body?.dataset?.json;
  if (bodyPath) return bodyPath;

  throw new Error('JSONのパスが見つかりません。');
}

async function loadData(jsonPath) {
  const res = await fetch(jsonPath, { cache: 'no-store' });
  if (!res.ok) throw new Error(`JSONを読み込めませんでした: ${res.status} ${res.statusText}`);
  return res.json();
}

// 改行(\n)を<br>に変換
function nl2br(text = '') {
  return String(text).replace(/\n/g, '<br>');
}

function setupTabs() {
  const tabWorldBtn = document.getElementById('tab-world');
  const tabCharsBtn = document.getElementById('tab-chars');
  const panelWorld = document.getElementById('panel-world');
  const panelChars = document.getElementById('panel-chars');

  const switchTo = (which) => {
    const isWorld = which === 'world';
    tabWorldBtn.setAttribute('aria-selected', String(isWorld));
    tabCharsBtn.setAttribute('aria-selected', String(!isWorld));
    panelWorld.hidden = !isWorld;
    panelChars.hidden = isWorld;
  };

  // 初期表示：世界設定タブ
  switchTo('world');

  tabWorldBtn.addEventListener('click', () => switchTo('world'));
  tabCharsBtn.addEventListener('click', () => switchTo('chars'));
}

function setupModal() {
  const modal = document.getElementById('charModal');
  const overlay = modal.querySelector('[data-close]');
  const btnClose = modal.querySelector('.modal__close');

  const open = () => { modal.hidden = false; document.body.style.overflow = 'hidden'; };
  const close = () => { modal.hidden = true; document.body.style.overflow = ''; };

  overlay.addEventListener('click', close);
  btnClose.addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) close(); });

  return { open, close };
}

function renderWorld(worldData) {
  // worldname (バーの見出し)
  const worldname = document.querySelector('.worldname');
  worldname.textContent = worldData?.name ?? '';

  // world items -> #worldTemplate から複製
  const tpl = document.getElementById('worldTemplate');
  const panelWorld = document.getElementById('panel-world');

  // 既存の生成要素を一旦消す（タブ切替後の再描画対策）
  panelWorld.querySelectorAll('.world-card').forEach(el => el.remove());

  (worldData?.items ?? []).forEach(item => {
    const node = tpl.content.cloneNode(true);
    node.querySelector('.wLine').textContent = item.title ?? '';
    const descBox = node.querySelector('.world-card .box-desc > p');
    descBox.innerHTML = nl2br(item.desc ?? '');
    panelWorld.appendChild(node);
  });
}

function renderMembers(members, onOpenModal) {
  const root = document.getElementById('char-grid');
  if (!root) return;
  root.innerHTML = '';

  const tpl = document.getElementById('charaTemplate');
  if (!tpl || !('content' in tpl)) return;

  members.forEach((m) => {
    // テンプレ複製（最初の要素を確実に取る）
    const frag = tpl.content.cloneNode(true);
    const card = frag.firstElementChild; // .chara-box
    const img  = card.querySelector('img');
    const name = card.querySelector('.chara-name');

    img.src = m.img || (Array.isArray(m.gallery) && m.gallery[0]) || '';
    img.alt = m.name ?? '';
    name.textContent = m.name ?? '';

    card.addEventListener('click', () => onOpenModal(m));
    root.appendChild(frag);
  });

}

// #########################################################################
// モーダル
// #########################################################################
function fillProfile(member) {
  // 上段
  const imgEl = document.getElementById('pImg');
  imgEl.src = member.img || (Array.isArray(member.gallery) && member.gallery[0]) || '';
  imgEl.alt = member.name ?? '';

  document.getElementById('pNameJp').textContent = member.name ?? '';
  document.getElementById('pNameEn').textContent = member.nameEn ?? '';

  // DLの各項目（無ければハイフン）
  const setText = (id, val) => { document.getElementById(id).textContent = val ?? '—'; };
  setText('pSex', member.sex);
  setText('pAge', member.age);
  setText('pBd', member.birth); 
  setText('pHeight', member.height);
  setText('pFirst', member.first);
  setText('pSecond', member.second);

  // 下段 items -> #sectionTemplate
  const profile = document.getElementById('charProfile');
  // 既存の section-card を削除してから差し込む
  profile.querySelectorAll('.section-card').forEach(el => el.remove());

  const tpl = document.getElementById('sectionTemplate');
  (member.items ?? []).forEach(it => {
    const node = tpl.content.cloneNode(true);
    node.querySelector('.cLine').textContent = it.title ?? '';
    node.querySelector('.section-card__body > p').innerHTML = nl2br(it.desc ?? '');
    profile.appendChild(node);
  });
}

(async function main() {
  try {
    setupTabs();
    const { open, close } = setupModal();

    const jsonPath = await getJsonPath();
    const data = await loadData(jsonPath);

    // world は配列、members も配列
    const world = Array.isArray(data.world) ? data.world[0] : null;
    const members = Array.isArray(data.members) ? data.members : [];

    // world パネル描画
    if (world) {
      // <title>
      if (world.name) {
        document.title = world.name;
      }
      // world.nameをh2.worldnameに表示
      const worldTitle = document.querySelector('.worldname');
      if (worldTitle && world.name) {
        worldTitle.textContent = world.name;
      }

      renderWorld(world);
    }

    // キャラ一覧とモーダル挙動
    renderMembers(members, (member) => {
      fillProfile(member);
      setupGallery(member);
      open();

      // スクロールを一番上に戻す
      const content = document.querySelector('.modal__content'); // または .modal__dialog
      if (content) {
        content.scrollTop = 0;
      }
    });

  } catch (e) {
    console.error(e);
    // 最低限の見た目エラー
    const bar = document.querySelector('.bar') || document.body;
    const div = document.createElement('div');
    div.style.color = 'crimson';
    div.style.padding = '1rem';
    div.textContent = `データ読み込みエラー: ${e.message}`;
    bar.appendChild(div);
  }
})();

// #########################################################################
// ギャラリー
// #########################################################################

let galleryController = null;

function setupGallery(member) {
  const wrap  = document.querySelector('.gallery');
  const img   = document.getElementById('photo');
  const dots  = document.getElementById('dots');
  const btnPrev = document.querySelector('.arrow-btn.prev');
  const btnNext = document.querySelector('.arrow-btn.next');

  // 要素チェック
  if (!wrap || !img || !dots) {
    console.warn('[gallery] 必要な要素が見つからない',
      { wrap: !!wrap, img: !!img, dots: !!dots });
    return;
  }

  // 旧リスナー解除
  if (galleryController) galleryController.abort();
  galleryController = new AbortController();
  const SIG = { signal: galleryController.signal };

  // 3ギャラリーデータを吸い上げ（string / {src} / {url} に対応）
  const raw = Array.isArray(member.gallery) ? member.gallery : [];
  const gallery = raw
    .map(x => {
      if (typeof x === 'string') return x;
      if (x && typeof x === 'object') return x.src || x.url || x.path || '';
      return '';
    })
    .filter(Boolean);

  if (gallery.length === 0) {
    wrap.hidden = true; // 非表示
    console.info('[gallery] 画像が0枚なので非表示');
    return;
  }

  // 表示を有効化
  wrap.hidden = false;
  wrap.removeAttribute('hidden');

  // 状態・UIを初期化
  let i = 0;
  const N = gallery.length;
  dots.innerHTML = '';
  for (let k = 0; k < N; k++) {
    const b = document.createElement('div');
    b.className = 'dot';
    dots.appendChild(b);
  }

  function preload(src) {
    if (!src) return;
    const im = new Image();
    im.src = src;
  }

  function show(nextIndex) {
    i = ((nextIndex % N) + N) % N;
    const src = gallery[i];
    img.src = src;
    img.alt = member.name ? `${member.name} の画像 ${i + 1}/${N}` : `画像 ${i + 1}/${N}`;

    dots.querySelectorAll('.dot').forEach((d, idx) => {
      d.classList.toggle('is-active', idx === i);
    });

    preload(gallery[(i + 1) % N]);
  }

  const next = () => show(i + 1);
  const prev = () => show(i - 1);

  btnNext?.addEventListener('click', next, SIG);
  btnPrev?.addEventListener('click', prev, SIG);
  document.addEventListener('keydown', (e) => {
    if (wrap.hidden) return;
    if (e.key === 'ArrowRight') next();
    if (e.key === 'ArrowLeft')  prev();
  }, SIG);

  const multi = N > 1;
  btnNext?.toggleAttribute('disabled', !multi);
  btnPrev?.toggleAttribute('disabled', !multi);
  dots.style.display = multi ? '' : 'none';

  show(0);
}


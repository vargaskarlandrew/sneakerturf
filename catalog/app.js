'use strict';

const $ = id => document.getElementById(id);
const config = window.CATALOG_CONFIG || {};
const spotlight = 'FD0884 025';
const picks = ['IE5836', 'FD0884 025', 'KI6918', 'M1906RA', 'BQ6817 600', 'KK3680', 'U204LSWD', '403587 02'];
const brands = ['Nike', 'Adidas', 'New Balance', 'Puma'];
const savedKey = 'sneakerturf.saved';
const norm = s => String(s ?? '').trim().toUpperCase();
const orderSize = (a,b) => Number(a.endsWith('W')) - Number(b.endsWith('W')) ||
  parseFloat(a) - parseFloat(b) || a.localeCompare(b);
const currency = new Intl.NumberFormat('en-PH', {style:'currency',currency:'PHP',minimumFractionDigits:0});
const money = n => currency.format(n);
let products = [], brand = '', size = '', onlySaved = false, connected = false;
let current, selection, saved = new Set();
try { saved = new Set(JSON.parse(localStorage.getItem(savedKey) || '[]')); } catch {}

function element(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

function iconButton(symbol, label, cls) {
  const button = element('button','icon ' + cls);
  button.setAttribute('aria-label', label);
  button.innerHTML = `<svg aria-hidden="true"><use href="#${symbol}"/></svg>`;
  return button;
}

function getBrand(model) {
  if (/\b(nike|vomero|dunk|precision|immortality|lebron|jordan|air max|air force)\b/i.test(model)) return 'Nike';
  if (/\b(adidas|adizero|samba|gazelle|spezial)\b/i.test(model)) return 'Adidas';
  if (/\b(nb|new balance)\b/i.test(model)) return 'New Balance';
  if (/\b(puma|speedcat)\b/i.test(model)) return 'Puma';
  return 'Other';
}

// The public feed has one row per size. Keep prices tied to their variants.
function groupRows(rows) {
  const groups = new Map();
  for (const row of rows) {
    const sku = norm(row.sku), key = sku || norm(row.model);
    if (!groups.has(key)) groups.set(key, {
      key, sku, name:row.model, brand:getBrand(row.model), variants:[], photo:''
    });
    const pair = groups.get(key);
    if (!pair.photo && /^https:\/\//i.test(row.image_url)) pair.photo = row.image_url;
    pair.variants.push({size:norm(row.size), price:Number(row.price)});
  }
  return [...groups.values()].map(pair => ({
    ...pair, sizes:[...new Set(pair.variants.map(v => v.size))].sort(orderSize)
  }));
}

function prices(pair, chosen) {
  const list = pair.variants.filter(v => !chosen || chosen === v.size).map(v => v.price);
  const min = Math.min(...list), max = Math.max(...list);
  return {min, text:money(min) + (min === max ? '' : ' – ' + money(max))};
}

function photo(pair, lazy = false) {
  const frame = element(lazy ? 'button' : 'div','photo','Photo unavailable');
  if (pair.photo) {
    const image = element('img');
    image.loading = lazy ? 'lazy' : 'eager';
    image.alt = pair.name;
    image.referrerPolicy = 'no-referrer';
    image.onerror = () => frame.textContent = 'Photo unavailable';
    image.src = pair.photo;
    frame.replaceChildren(image);
  }
  return frame;
}

function updateSaved() {
  const count = products.filter(p => saved.has(p.key)).length;
  $('savedCount').hidden = !count;
  $('savedCount').textContent = count;
  $('saved').setAttribute('aria-pressed', onlySaved);
}

function card(pair) {
  const item = element('article','card');
  const title = element('h3');
  const open = element('button','',pair.name);
  open.onclick = () => showPair(pair, size);
  title.append(open);
  const save = iconButton('heart', 'Save ' + pair.name, 'save');
  save.setAttribute('aria-pressed', saved.has(pair.key));
  save.onclick = () => {
    if (saved.has(pair.key)) saved.delete(pair.key);
    else saved.add(pair.key);
    try { localStorage.setItem(savedKey, JSON.stringify([...saved])); } catch {}
    save.setAttribute('aria-pressed', saved.has(pair.key));
    updateSaved();
    if (onlySaved) render();
  };
  const available = element('div','available','US ');
  for (const value of pair.sizes) {
    const chip = element('button','',value);
    chip.setAttribute('aria-label',pair.name + ', US ' + value);
    chip.setAttribute('aria-pressed',value === size);
    chip.onclick = () => showPair(pair, value);
    available.append(chip);
  }
  const thumbnail = photo(pair,true);
  thumbnail.onclick = open.onclick;
  thumbnail.setAttribute('aria-label', 'View ' + pair.name);
  item.append(thumbnail,element('span','sku',pair.sku || pair.brand),title,
    element('div','price',prices(pair,size).text),available,save);
  return item;
}

function chooseSize(value) {
  size = value;
  $('sizeMenu').hidden = true;
  $('sizeButton').setAttribute('aria-expanded', false);
  $('sizeButton').focus();
  render();
}

function render() {
  const query = norm($('search').value);
  const terms = query.split(/[\s-]+/);
  const pool = products.filter(p => (!onlySaved || saved.has(p.key)) &&
    (!size || p.sizes.includes(size)) &&
    terms.every(t => norm(p.brand + ' ' + p.name + ' ' + p.sku).includes(t)));
  const filtered = pool.filter(p => !brand || brand === p.brand);
  const rank = p => {
    const i = picks.indexOf(p.sku);
    return i < 0 ? picks.length : i;
  };
  const sort = $('sort').value;
  filtered.sort((a,b) => {
    if (sort === 'low' || sort === 'high') {
      return (prices(a,size).min - prices(b,size).min) * (sort === 'low' ? 1 : -1);
    }
    return (sort === 'featured' && rank(a) - rank(b)) || a.name.localeCompare(b.name);
  });
  $('sortLabel').textContent = $('sort').selectedOptions[0].text;
  $('sizeLabel').textContent = size ? 'US ' + size : 'All sizes';
  for (const button of $('size').children) button.setAttribute('aria-pressed',button.textContent === size);
  for (const button of $('brands').children) {
    button.setAttribute('aria-pressed',button.value === brand);
    if (!button.value) button.querySelector('small').textContent = pool.length;
  }
  updateSaved();
  const count = filtered.length + (filtered.length === 1 ? ' pair' : ' pairs');
  $('summary').textContent = [onlySaved ? 'Saved' : '', count, brand, size && 'US ' + size, query && '“' + $('search').value.trim() + '”'].filter(Boolean).join(' · ');
  $('results').hidden = !(brand || size || query || onlySaved);
  if (!connected) return;
  $('status').className = filtered.length ? 'sr-only' : '';
  $('status').textContent = filtered.length ? count + ' available' :
    !products.length ? 'No pairs are available right now.' :
    onlySaved && $('savedCount').hidden ? 'No saved pairs yet. Tap the heart on a pair to save it here.' :
    'No matching pairs. Try a different search or size.';
  $('grid').replaceChildren(...filtered.map(card));
}

function reset() {
  onlySaved = false;
  size = brand = $('search').value = '';
  $('sort').value = 'featured';
  render();
}

function setOptions() {
  const options = [...new Set(products.flatMap(p => p.sizes))].sort(orderSize);
  if (!options.includes(size)) size = '';
  $('size').replaceChildren(...options.map(value => {
    const button = element('button','',value);
    button.onclick = () => chooseSize(value);
    return button;
  }));
  const availableBrands = [...brands,'Other'].filter(b => products.some(p => p.brand === b));
  if (!availableBrands.includes(brand)) brand = '';
  $('brands').replaceChildren(...['', ...availableBrands].map(value => {
    const button = element('button','',value || 'All pairs');
    button.value = value;
    if (!value) button.append(element('small'));
    button.onclick = () => { brand = value; render(); };
    return button;
  }));
  const pair = products.find(p => p.sku === spotlight);
  $('hero').hidden = !pair;
  if (pair) {
    $('heroPrice').textContent = prices(pair).text;
    $('featured').disabled = false;
    $('featured').onclick = () => showPair(pair, size);
  }
}

function showPair(pair, initial) {
  current = pair.key;
  $('name').textContent = pair.name;
  $('code').textContent = [pair.brand,pair.sku].filter(Boolean).join(' / ');
  const picture = photo(pair);
  picture.id = 'picture';
  $('picture').replaceWith(picture);
  const range = new Set(pair.sizes);
  if (pair.sizes.some(v => !v.endsWith('W'))) for (let i=7;i<=12;i+=0.5) range.add(String(i));
  if (pair.sizes.some(v => v.endsWith('W'))) for (let i=5;i<=11;i+=0.5) range.add(i+'W');
  function select(value) {
    selection = value;
    $('price').textContent = prices(pair,value).text;
    for (const b of $('variants').children) b.setAttribute('aria-pressed',b.textContent === value);
    $('inquiry').hidden = $('openIG').hidden = true;
    $('ask').hidden = false;
    $('copied').textContent = '';
    $('message').value = `Hi Sneaker Turf! Is the ${pair.name}${pair.sku ? ' ('+pair.sku+')' : ''} in US ${value} available for ${$('price').textContent}?`;
  }
  $('variants').replaceChildren(...[...range].sort(orderSize).map(value => {
    const button = element('button','',value);
    button.disabled = !pair.sizes.includes(value);
    button.onclick = () => select(value);
    return button;
  }));
  select(pair.sizes.includes(initial) ? initial : pair.sizes[0]);
  if (!$('product').open) {
    $('product').showModal();
    $('product').scrollTop = 0;
  }
}

async function copyMessage() {
  try {
    await navigator.clipboard.writeText($('message').value);
    $('copied').textContent = 'Copied';
  } catch {
    $('message').select();
    $('copied').textContent = 'Select and copy the text above.';
  }
}

$('ask').onclick = () => {
  $('ask').hidden = true;
  $('inquiry').hidden = $('openIG').hidden = false;
  $('copy').focus();
  $('openIG').scrollIntoView({block:'nearest'});
};
$('copy').onclick = copyMessage;
for (const dialog of document.querySelectorAll('dialog')) {
  const close = iconButton('close','Close','dismiss');
  close.onclick = () => dialog.close();
  dialog.append(close);
  dialog.addEventListener('click', e => {
    const rect = dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
      if (e.target === dialog) dialog.close();
    }
  });
}
for (const button of document.querySelectorAll('[data-dialog]')) {
  button.onclick = () => $(button.dataset.dialog).showModal();
}

function togglePanel(button, panel, open) {
  $(button).setAttribute('aria-expanded',open);
  $(panel).classList.toggle('open',open);
}
$('showNav').onclick = () => togglePanel('showNav','nav',!$('nav').classList.contains('open'));
$('showSearch').onclick = () => {
  const open = !$('searchbox').classList.contains('open');
  togglePanel('showSearch','searchbox',open);
  if (open) $('search').focus();
};
$('sizeButton').onclick = () => {
  $('sizeMenu').hidden = !$('sizeMenu').hidden;
  $('sizeButton').setAttribute('aria-expanded',!$('sizeMenu').hidden);
};
function dismissMenus(target) {
  if (!target?.closest('.size-wrap')) {
    $('sizeMenu').hidden = true;
    $('sizeButton').setAttribute('aria-expanded', false);
  }
  if (!target?.closest('#showSearch, #searchbox')) togglePanel('showSearch','searchbox',false);
  if (!target?.closest('#showNav')) togglePanel('showNav','nav',false);
}
document.addEventListener('click', e => dismissMenus(e.target));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') dismissMenus();
  if (e.key === 'Enter' && e.target === $('search')) {
    $('search').blur();
    dismissMenus();
    $('catalog').scrollIntoView();
  }
});
$('clearSize').onclick = () => chooseSize('');
$('search').oninput = render;
$('sort').onchange = render;
$('reset').onclick = $('shop').onclick = reset;
$('saved').onclick = () => {
  const next = !onlySaved;
  reset();
  onlySaved = next;
  render();
  $('catalog').scrollIntoView();
};

async function load() {
  if ($('refresh').disabled) return;
  $('refresh').disabled = true;
  try {
    const url = new URL(config.url);
    if (url.protocol !== 'https:') throw Error('Invalid project URL');
    const key = config.key;
    if (key?.startsWith('ey')) {
      const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
      if (payload.role !== 'anon') throw Error('Use an anon key only');
    } else if (!key?.startsWith('sb_publishable_')) throw Error('Use a public key');
    const response = await fetch(url.origin + '/rest/v1/rpc/sneakerturf_catalog_v1', {
      method:'POST', body:'{}', cache:'no-store',
      headers:{apikey:key,'Content-Type':'application/json',...(key.startsWith('ey') ? {Authorization:'Bearer '+key} : {})}
    });
    if (!response.ok) throw Error('Connection failed (' + response.status + ')');
    const next = groupRows(await response.json());
    if (!connected || JSON.stringify(next) !== JSON.stringify(products)) {
      if ($('product').open) {
        const pair = next.find(p => p.key === current);
        if (!pair || !pair.sizes.includes(selection)) $('product').close();
        else if (JSON.stringify(pair) !== JSON.stringify(products.find(p => p.key === current))) showPair(pair, selection);
      }
      products = next;
      connected = true;
      setOptions();
      render();
    }
    $('setup').hidden = true;
  } catch {
    connected = false;
    $('product').close();
    $('hero').hidden = true;
    $('grid').replaceChildren();
    $('status').className = '';
    $('status').textContent = 'Unable to load stock. Check your connection and refresh.';
  } finally {
    $('refresh').disabled = false;
  }
}
$('refresh').onclick = load;
$('connect').onclick = () => {
  config.url = $('url').value.trim();
  config.key = $('key').value.trim();
  load();
};
if (config.url && config.key) load();
else {
  $('hero').hidden = true;
  $('setup').hidden = false;
  $('status').textContent = 'Connect the database to preview actual inventory.';
}
setInterval(() => { if (config.url && config.key && $('setup').hidden && !document.hidden) load(); },60000);

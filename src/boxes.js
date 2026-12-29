import QRCode from 'qrcode';
import './boxes.css';

const $ = id => document.getElementById(id);
const code = b => 'ST-' + String(b.box_number).padStart(6, '0');
const boxFields = 'id,box_number,inventory_id,sale_id,retired_at,inventory(id,model,sku,size,location,price,quantity,image_url)';
const publicBase = import.meta.env.VITE_BOX_BASE_URL || 'https://sneakerturf-deploy.vercel.app/';
const base = import.meta.env.DEV ? location.origin : publicBase;
const urlFor = b => new URL('?box=' + encodeURIComponent(b.id), base).href;
const qr = b => QRCode.toString(urlFor(b), {type:'svg', errorCorrectionLevel:'M', margin:4});
const missing = 'Box labels are unavailable. Check team access and the box label migration.';
const channels = ['Instagram','Facebook','Walk-in','TikTok','Other'];

export function boxTools({db, esc, peso, sneakerPhoto, alertMsg, showModal, closeModal}) {
  // Page through the label table independently of the inventory table's row limit.
  async function available(itemId, newest) {
    const boxes = [];
    for (;;) {
      const limit = Math.min(500, newest ? newest - boxes.length : 500);
      let q = db.from('inventory_boxes').select(boxFields).is('sale_id',null).is('retired_at',null);
      if (itemId) q = q.eq('inventory_id',itemId);
      const {data,error} = await q.order('box_number',{ascending:!newest})
        .range(boxes.length,boxes.length+limit-1);
      if (error) throw Error(missing);
      boxes.push(...data);
      if (data.length < limit || boxes.length === newest) return boxes;
    }
  }

  async function sell(item, ids, form) {
    const {model,sku,size,location,price} = item;
    const {error} = await db.rpc('record_box_sale',{
      p_inventory_id:item.id, p_box_ids:ids,
      p_expected:{model,sku,size,location,price:Number(price)},
      p_channel:form.get('channel'),
      p_unit_price:form.get('unit_price') === '' ? null : Number(form.get('unit_price'))
    });
    if (error) throw error;
  }

  // Sales entered through the existing searchable picker must consume the same
  // physical IDs as a QR sale. Never guess which of several boxes was sold.
  function bindPicker(form) {
    const list = form.querySelector('#boxChoice');
    const amount = form.elements.quantity;
    let generation = 0, options = [];
    function update() {
      const selected = [...list.querySelectorAll('input:checked')];
      const all = Number(amount.value) === options.length;
      if (all) list.querySelectorAll('input').forEach(input => input.checked = true);
      list.hidden = options.length <= 1;
      const needed = all || selected.length === Number(amount.value);
      form.querySelector('[type=submit]').disabled = !options.length || !needed;
      const note = list.querySelector('small');
      if (note) note.textContent = all ? 'All boxes selected' : 'Choose ' + amount.value + ' by label number';
    }
    function clear() {
      generation++;
      options = [];
      list.hidden = true;
      list.replaceChildren();
      form.querySelector('[type=submit]').disabled = true;
    }
    amount.addEventListener('input', () => {
      list.querySelectorAll('input').forEach(input => input.checked=false);
      update();
    });
    list.onchange = update;
    async function choose(item) {
      clear();
      const token = generation;
      try {
        const boxes = await available(item.id);
        if (token !== generation) return;
        if (!boxes.length || boxes.length !== Number(item.quantity)) throw Error('Stock changed. Reopen the sale form.');
        options = boxes;
        list.innerHTML = '<b>Box numbers</b> <small></small><div>' + boxes.map(b =>
          `<label><input name="box" type="checkbox" value="${esc(b.id)}">${code(b)}</label>`).join('') + '</div>';
        update();
      } catch (err) {
        if (token === generation) alertMsg(err.message,true);
      }
    }
    return {clear,choose};
  }

  async function printLabels(boxes, thermal) {
    const pages = [];
    const perPage = thermal ? 1 : 27;
    for (let i=0; i<boxes.length; i+=perPage) {
      const labels = await Promise.all(boxes.slice(i,i+perPage).map(async b => {
        const item = b.inventory;
        return `<div class="box-sticker">${await qr(b)}<div>
          <b>SNEAKER TURF</b><strong>US ${esc(item.size)}</strong>
          <span>${esc(item.model)}</span><em>${esc(item.sku)}</em><b>${code(b)}</b>
        </div></div>`;
      }));
      pages.push(`<section class="box-sheet">${labels.join('')}</section>`);
    }
    const output = document.createElement('div');
    output.id = 'boxPrint';
    output.className = thermal ? 'thermal' : 'a4';
    output.innerHTML = `<style>@page { size: ${thermal ? '50mm 30mm' : 'A4 portrait'}; margin:0 }</style>` + pages.join('');
    document.getElementById('boxPrint')?.remove();
    document.body.append(output);
    window.addEventListener('afterprint', () => output.remove(), {once:true});
    window.print();
  }

  async function labels(itemId, newest, locationFilter='All', onlyId) {
    const root = $('modal');
    root.innerHTML = `<div class="overlay"><section class="dialog box-dialog" role="dialog" aria-modal="true" aria-labelledby="boxTitle">
      <div class="dialoghead"><h2 id="boxTitle">${newest ? 'New box labels' : 'Box labels'}</h2><button class="x" aria-label="Close">×</button></div>
      <div id="boxPanel">Loading available pairs…</div></section></div>`;
    root.querySelector('.x').onclick = closeModal;
    const panel = $('boxPanel');
    try {
      let rows = await available(itemId,newest);
      if (!panel.isConnected) return;
      if (onlyId) rows = rows.filter(b => b.id === onlyId);
      if (!rows.length) { panel.textContent='No available boxes to print.'; return; }
      panel.innerHTML = `<div class="box-filters">
        <input type="search" id="boxSearch" aria-label="Search labels" placeholder="Search model, SKU, size or box number">
        <select id="boxLocation" aria-label="Label location"><option value="All">Both locations</option><option>Warehouse</option><option>COP Garden</option></select>
      </div>
      <div class="box-bulk"><label><input type="checkbox" id="allBoxes"> Select visible</label><span id="boxCount"></span></div>
      <div id="boxList"></div>
      <div class="box-foot"><select id="boxPaper" aria-label="Paper format">
        <option value="a4">A4 · 27 labels per sheet</option><option value="thermal">Thermal · 50 × 30 mm</option>
      </select><button id="printBoxes" class="primary">Print</button></div>
      <p class="box-hint">${import.meta.env.DEV ? 'Local trial · Use Open to simulate a phone scan. These codes point to this computer only.' : 'Print at 100% scale with headers and footers off. Scan with a phone camera and sign in to view the pair.'}</p>`;
      $('boxLocation').value = locationFilter;
      const selected = new Set();
      let visible = [];
      function counts() {
        const count = visible.filter(b=>selected.has(b.id)).length;
        $('boxCount').textContent = count + ' of ' + visible.length + ' selected';
        $('allBoxes').checked = count>0 && count===visible.length;
        $('allBoxes').indeterminate = count>0 && count<visible.length;
        $('printBoxes').disabled = !count;
        const pages = Math.ceil(count / ($('boxPaper').value === 'thermal' ? 1 : 27));
        $('printBoxes').textContent = count ? 'Print ' + count + (count===1?' label':' labels') + ' · ' + pages + (pages===1?' page':' pages') : 'Print labels';
      }
      function filter() {
        const terms = $('boxSearch').value.trim().toLowerCase().split(/\s+/);
        const loc = $('boxLocation').value;
        visible = rows.filter(b => {
          const i=b.inventory;
          const text = [code(b),i.sku,i.model,'US '+i.size].join(' ').toLowerCase();
          return (loc==='All'||i.location===loc) && terms.every(term=>text.includes(term));
        });
        const ids = new Set(visible.map(b=>b.id));
        for (const row of $('boxList').children) row.hidden = !ids.has(row.dataset.box);
        counts();
      }
      $('boxList').innerHTML = (await Promise.all(rows.map(async b => {
        const i=b.inventory;
        return `<div class="box-line" data-box="${esc(b.id)}">
          <label><input type="checkbox" aria-label="Select ${code(b)}" value="${esc(b.id)}">
            ${await qr(b)}<span><small>${code(b)} · US ${esc(i.size)}</small><b>${esc(i.model)}</b>
            <small>${esc(i.sku)} · ${esc(i.location)}</small></span></label>
          <a href="${esc(urlFor(b))}" aria-label="Open ${code(b)}">Open ↗</a></div>`;
      }))).join('');
      if (!panel.isConnected) return;
      $('boxList').onchange = ({target}) => {
        if (target.checked) selected.add(target.value); else selected.delete(target.value);
        counts();
      };
      $('allBoxes').onchange = () => {
        for (const input of $('boxList').querySelectorAll('.box-line:not([hidden]) input')) {
          input.checked=$('allBoxes').checked;
          if(input.checked) selected.add(input.value); else selected.delete(input.value);
        }
        counts();
      };
      $('boxSearch').oninput=filter;
      $('boxLocation').onchange=filter;
      $('boxPaper').onchange=counts;
      $('printBoxes').onclick = async () => {
        const chosen = visible.filter(b=>selected.has(b.id));
        const thermal = $('boxPaper').value==='thermal';
        $('printBoxes').disabled=true;
        try {
          const fresh = new Map((await available(itemId)).map(b=>[b.id,b]));
          if (chosen.some(b=>!fresh.has(b.id) || JSON.stringify(b.inventory)!==JSON.stringify(fresh.get(b.id).inventory)))
            throw Error('Stock changed. Reopen the label list before printing.');
          if (panel.isConnected) await printLabels(chosen,thermal);
        } catch (e) {alertMsg(e.message,true)}
        finally {if(panel.isConnected) counts()}
      };
      filter();
      if (itemId || onlyId) $('allBoxes').click();
    } catch(e) {panel.textContent=e.message}
  }

  async function scan(id) {
    const root = $('modal');
    root.innerHTML = '<div class="overlay"><section class="dialog box-dialog">Checking box…</section></div>';
    let box, error;
    if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
      const response = await db.from('inventory_boxes').select(boxFields).eq('id',id).maybeSingle();
      box = response.data;
      error = response.error;
    }
    if (!root.isConnected) return;
    if (!box?.inventory) {
      closeModal();
      alertMsg(error ? missing : 'Box not found. Check the printed label.', true);
      return;
    }
    const item = box.inventory;
    const status = box.sale_id ? 'Sold' : box.retired_at ? 'Removed from stock' : 'Available';
    const active = status === 'Available';
    showModal('Box ' + code(box), `
      <div class="box-detail">
        ${sneakerPhoto(item)}
        <div><span class="pill ${active?'':'red'}">${status}</span>
        <h2>${esc(item.model)}</h2><small>${esc(item.sku)}</small></div>
      </div>
      <dl class="box-facts">
        <div><dt>US size</dt><dd>${esc(item.size)}</dd></div>
        <div><dt>Location</dt><dd>${esc(item.location)}</dd></div>
        <div><dt>List price</dt><dd>${peso(item.price)}</dd></div>
      </dl>
      ${active ? `<button type="button" class="outline" id="reprint">Reprint this label</button>
        <button type="button" class="primary" id="markSold">Mark as sold</button>
        <div id="boxSale" hidden>
          <label>Sales channel<select name="channel">${channels.map(c=>'<option>'+c+'</option>').join('')}</select></label>
          <label>Actual selling price (₱)<input type="number" name="unit_price" step="0.01" min="0" placeholder="Use list price"></label>
          <p>Confirm to record one sale and deduct one pair from ${esc(item.location)}.</p>
        </div>` : '<p>This label is inactive. It cannot be sold again.</p>'}`,async form => {
          if (!active || $('boxSale').hidden) throw Error('Review the box first.');
          await sell(item,[box.id],form);
          return () => alertMsg('Sold ' + code(box) + ' · 1 pair deducted from ' + item.location);
        });
    const submit = $('modalForm').querySelector('[type=submit]');
    submit.textContent='Confirm sale';
    submit.hidden=true;
    $('cancel').textContent='Close';
    if (!active) return;
    $('reprint').onclick=()=>labels(item.id,null,'All',box.id);
    $('markSold').onclick=()=>{
      $('markSold').hidden=true;
      $('reprint').hidden=true;
      submit.hidden=$('boxSale').hidden=false;
      $('cancel').textContent='Cancel';
      $('modalForm').elements.channel.focus();
    };
  }

  return {scan,labels,sell,bindPicker};
}

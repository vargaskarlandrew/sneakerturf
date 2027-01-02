import {mountSales} from './sales-report.js';
import { createClient } from '@supabase/supabase-js';
import './style.css';
import {mountStorefront} from './storefront.js';
const localAnalytics = import.meta.env.MODE === 'analytics-preview';
import {boxTools} from './boxes.js';
const url=import.meta.env.VITE_SUPABASE_URL, key=import.meta.env.VITE_SUPABASE_ANON_KEY;
const configured=!!(url&&key&&!url.includes('YOUR_PROJECT'));
const db=configured?createClient(url,key):null;
const app=document.getElementById('app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const peso=n=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',maximumFractionDigits:2}).format(Number(n)||0);
const date=s=>new Date(s).toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric'});
const localInput=d=>{let x=new Date(d);return new Date(x.getTime()-x.getTimezoneOffset()*60000).toISOString().slice(0,16)};
let session=null,member=null,tab='dashboard',data={inventory:[],sales:[],expenses:[],posts:[],members:[],invites:[]},busy=false,calendarMonth=new Date();
const boxes=boxTools({db,esc,peso,sneakerPhoto,alertMsg,showModal,closeModal});
const scanId=new URLSearchParams(location.search).get('box');
if(scanId) tab='inventory';
else if(location.hash==='#reports') tab='reports';
else if (localAnalytics || location.hash==='#storefront') tab='storefront';
const admin=()=>member?.role==='admin';
const nav=[['dashboard','◫','Dashboard'],['inventory','▣','Inventory'],['sales','↗','Sales'],['reports','▥','Sales Analytics'],['storefront','◴','Storefront Analytics'],['calendar','▦','Content Calendar'],['insights','◷','Posting Insights'],['expenses','₱','Expenses'],['team','♙','Team']];
const field=(label,name,type='text',extra='')=>`<label>${label}<input name="${name}" type="${type}" ${extra} required /></label>`;
function alertMsg(message,error=false){let el=document.getElementById('toast');if(!el){el=document.createElement('div');el.id='toast';document.body.appendChild(el)}el.textContent=message;el.className=error?'toast error':'toast';setTimeout(()=>el.remove(),4200)}
function login(){document.getElementById('sr')?.cleanup();app.innerHTML=`<main class="auth"><div class="authbox"><div class="brandmark">ST<span>•</span></div><div class="eyebrow">SNEAKER TURF PH</div><h1>Your business.<br/>One dashboard.</h1><p>Secure cloud inventory, sales and content planning for your team.</p>${!configured?`<div class="warning">Cloud setup required. Copy <code>.env.example</code> to <code>.env</code> and add your Supabase project URL and publishable key.</div>`:''}<form id="loginForm"><label>Email<input name="email" type="email" placeholder="you@business.com" required /></label><label>Password<input name="password" type="password" minlength="6" required /></label><button class="primary" ${!configured?'disabled':''}>Sign in</button></form><button class="link" id="signup">First time? Create an account with an approved email</button><div class="footnote">Only approved business accounts can access the dashboard.</div></div></main>`;
 document.getElementById('loginForm').onsubmit=async e=>{e.preventDefault();let f=new FormData(e.target);try{let {error}=await db.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});if(error)throw error}catch(err){alertMsg(err.message,true)}};
 document.getElementById('signup').onclick=async()=>{let email=prompt('Enter your approved email address');if(!email)return;let password=prompt('Create a password (at least 6 characters)');if(!password)return;let {error}=await db.auth.signUp({email,password});alertMsg(error?error.message:'Account requested. Confirm your email if required, then sign in.',!!error)};
}
async function fetchAll(){if(!member)return;let names=['inventory','sales','posts','expenses',...(admin()?['members','invites']:[])];await Promise.all(names.map(async name=>{let q=db.from(name).select('*');if(name==='sales')q=q.order('sold_at',{ascending:false});if(name==='posts')q=q.order('scheduled_at');let {data:rows,error}=await q;if(error)console.error(name,error);else data[name]=name==='sales'?(rows||[]).filter(row=>!row.voided_at):rows||[]}));if(!admin()){data.members=[];data.invites=[]}}
async function checkMember(){let {data:res,error}=await db.from('members').select('*').eq('user_id',session.user.id).eq('active',true).maybeSingle();member=error?null:res;if(!member){app.innerHTML=`<main class="auth"><div class="authbox"><div class="brandmark">ST<span>•</span></div><h2>Access pending</h2><p>Your account is not yet approved. Ask the administrator to add your email, then contact them to activate your account.</p><button class="primary" id="out">Sign out</button></div></main>`;document.getElementById('out').onclick=()=>db.auth.signOut();return}await fetchAll();render();
 if(scanId && new URLSearchParams(location.search).has('box')) await boxes.scan(scanId);
}
function layout(content){app.innerHTML=`<div class="shell"><aside class="sidebar"><div class="logo"><div class="brandmark">ST<span>•</span></div><div><b>SNEAKER TURF</b><small>BUSINESS HUB</small></div></div><div class="navtitle">WORKSPACE</div><nav>${nav.filter(n=>admin()||!['team','storefront','reports'].includes(n[0])).map(([id,ic,title])=>`<button data-tab="${id}" class="nav ${tab===id?'active':''}"><span>${ic}</span>${title}</button>`).join('')}</nav><div class="sidebarbottom"><div class="avatar">${esc(session.user.email[0].toUpperCase())}</div><div class="account"><strong>${admin()?'Administrator':'Staff'}</strong><small>${esc(session.user.email)}</small></div><button id="logout" title="Sign out">↪</button></div></aside><div class="main"><header class="topbar"><button id="menu">☰</button><span>Workspace / <b>${esc(nav.find(n=>n[0]===tab)?.[2])}</b></span><div class="cloud"><span class="dot"></span> ${localAnalytics?'Local preview':'Cloud connected'}</div></header><div class="content">${content}</div></div></div><div id="modal"></div>`;
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render()});document.getElementById('logout').onclick=()=>db.auth.signOut();document.getElementById('menu').onclick=()=>document.querySelector('.sidebar').classList.toggle('open')}
function heading(title,sub,button='',id=''){return `<div class="heading"><div><div class="eyebrow">SNEAKER TURF PH / WORKSPACE</div><h1>${title}</h1><p>${sub}</p></div>${button?`<button class="primary" id="${id}">+ ${button}</button>`:''}</div>`}
function metric(title,value,detail,icon){return `<div class="metric"><div class="metriclabel">${title}<span>${icon}</span></div><div class="metricvalue">${value}</div><div class="muted">${detail}</div></div>`}
function dashboard(){let now=new Date(),month=now.getMonth(),year=now.getFullYear(),sales=data.sales.filter(s=>{let d=new Date(s.sold_at);return d.getMonth()===month&&d.getFullYear()===year}),revenue=sales.reduce((a,s)=>a+s.quantity*s.unit_price,0),cogs=sales.reduce((a,s)=>a+s.quantity*s.unit_cost,0),expenses=data.expenses.filter(e=>{let d=new Date(e.spent_at+'T12:00:00');return d.getMonth()===month&&d.getFullYear()===year}).reduce((a,e)=>a+Number(e.amount),0),units=data.inventory.reduce((a,i)=>a+i.quantity,0);return `${heading('Business overview','A clear picture of your inventory, sales, and content plans.')}<div class="metrics">${metric('Available pairs',units,'Across '+data.inventory.length+' inventory entries','▣')}${metric('Monthly revenue',peso(revenue),'Recorded sales this month','↗')}${admin()?metric('Monthly net profit',peso(revenue-cogs-expenses),'After cost of goods and expenses','₱'):''}${metric('Upcoming posts',data.posts.filter(p=>p.status==='Planned'&&new Date(p.scheduled_at)>now).length,'Scheduled content','▦')}</div><div class="twocol"><section class="panel"><div class="panelhead"><h2>Recent sales</h2><button class="link" data-go="sales">View all →</button></div>${data.sales.length?`<div class="tablewrap"><table><thead><tr><th>Sneaker</th><th>Qty</th><th>Date</th><th>Revenue</th></tr></thead><tbody>${data.sales.slice(0,6).map(s=>`<tr><td><b>${esc(s.model)}</b><small>US ${esc(s.size)}</small></td><td>${s.quantity}</td><td>${date(s.sold_at)}</td><td>${peso(s.quantity*s.unit_price)}</td></tr>`).join('')}</tbody></table></div>`:empty('No sales recorded yet')}</section><section class="panel"><div class="panelhead"><h2>Upcoming content</h2><button class="link" data-go="calendar">Open calendar →</button></div>${data.posts.filter(p=>p.status==='Planned'&&new Date(p.scheduled_at)>now).slice(0,6).map(p=>`<div class="upcoming"><div class="daychip">${new Date(p.scheduled_at).getDate()}<small>${new Date(p.scheduled_at).toLocaleString('en-PH',{month:'short'})}</small></div><div><b>${esc(p.title)}</b><small>${esc(p.platform)} · ${new Date(p.scheduled_at).toLocaleTimeString('en-PH',{hour:'numeric',minute:'2-digit'})}</small></div></div>`).join('')||empty('No upcoming posts')}</section></div>`}
function empty(s){return `<div class="empty">${s}</div>`}
const stockLocation=i=>i.location||'Warehouse';
function inventory(){let warehouse=data.inventory.filter(i=>stockLocation(i)==='Warehouse'),cop=data.inventory.filter(i=>stockLocation(i)==='COP Garden'),sum=rows=>rows.reduce((n,i)=>n+Number(i.quantity||0),0),value=rows=>rows.reduce((n,i)=>n+Number(i.quantity||0)*Number(i.cost||0),0);return `${heading('Inventory','Manage every pair, size, cost, and stock location.','Add sneaker','addInventory')}<div class="metrics">${metric('Warehouse pairs',sum(warehouse),'Available in warehouse','▣')}${metric('COP Garden pairs',sum(cop),'Consigned stock','▣')}${metric('Total available pairs',sum(data.inventory),'Across both locations','▣')}${metric('Total inventory value',peso(value(data.inventory)),'Available stock at purchase cost','₱')}${metric('Warehouse inventory value',peso(value(warehouse)),'Warehouse stock at purchase cost','₱')}${metric('COP Garden inventory value',peso(value(cop)),'Consigned stock at purchase cost','₱')}</div><section class="panel"><div class="toolbar box-toolbar"><input id="search" placeholder="Search sneaker, SKU or size..." /><select id="locationFilter" aria-label="Filter inventory by location"><option value="All">All locations</option><option value="Warehouse">Warehouse</option><option value="COP Garden">COP Garden</option></select><select id="stockFilter" aria-label="Filter inventory by availability"><option value="available">In stock</option><option value="out">Out of stock</option></select><button class="outline box-launch" id="boxLabels">QR labels</button></div><div class="tablewrap"><table><thead><tr><th>Model / SKU</th><th>Size</th><th>Location</th><th>Stock</th><th>Cost</th><th>List price</th><th>Action</th></tr></thead><tbody id="inventoryRows">${inventoryRows(data.inventory)}</tbody></table></div></section>`}

const skuKey=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
function verifiedSkuImage(sku){return data.inventory.find(x=>skuKey(x.sku)===skuKey(sku)&&skuKey(sku)&&/^https:\/\//i.test(x.image_url||''))?.image_url||''}
function sneakerPhoto(i){const image=i.image_url||verifiedSkuImage(i.sku);return image?`<img class="sneaker-thumb" src="${esc(image)}" alt="${esc(i.model)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><span class="shoe-placeholder" style="display:none">◈</span>`:'<span class="shoe-placeholder">◈</span>'}
function inventoryRows(rows, availability='available'){
 rows=rows.filter(i=>availability==='out'?Number(i.quantity)===0:Number(i.quantity)>0);
 return rows.length?rows.map(i=>`<tr><td><div class="shoe-cell">${sneakerPhoto(i)}<div><b>${esc(i.model)}</b><small>${esc(i.sku||'No SKU')}</small></div></div></td><td>${esc(i.size)}</td><td>${esc(stockLocation(i))}</td><td><span class="pill ${Number(i.quantity)>0?'':'red'}">${i.quantity} available</span></td><td>${peso(i.cost)}</td><td>${peso(i.price)}</td><td>${i.quantity>0?'<button class="outline" data-labels="'+esc(i.id)+'">QR</button> ':''}<button class="outline" data-edit="${i.id}">Edit</button></td></tr>`).join(''):`<tr><td colspan="7">${empty('No inventory found')}</td></tr>`}
function sales(){return `${heading('Sales records','Every sale reduces stock automatically.','Record sale','addSale')}<section class="panel"><div class="tablewrap"><table><thead><tr><th>Product</th><th>Qty</th><th>Channel</th><th>Date</th><th>Sold at</th>${admin()?'<th>Gross profit</th>':''}</tr></thead><tbody>${data.sales.map(s=>`<tr><td><b>${esc(s.model)}</b><small>US ${esc(s.size)}</small></td><td>${s.quantity}</td><td>${esc(s.channel)}</td><td>${date(s.sold_at)}</td><td>${peso(s.unit_price*s.quantity)}</td>${admin()?`<td>${peso((s.unit_price-s.unit_cost)*s.quantity)}</td>`:''}</tr>`).join('')||`<tr><td colspan="6">${empty('No sales yet')}</td></tr>`}</tbody></table></div></section>`}
function calendar(){let y=calendarMonth.getFullYear(),m=calendarMonth.getMonth(),first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate(),cells='';for(let i=0;i<first;i++)cells+='<div class="calcell mutedcell"></div>';for(let d=1;d<=days;d++){let items=data.posts.filter(p=>{let t=new Date(p.scheduled_at);return t.getFullYear()===y&&t.getMonth()===m&&t.getDate()===d});cells+=`<div class="calcell"><b>${d}</b>${items.map(p=>`<button class="event" data-post="${p.id}" title="${esc(p.title)}">${esc(p.title)}<small>${esc(p.platform)}</small></button>`).join('')}</div>`}return `${heading('Content calendar','Plan Instagram and Facebook content with your team.','Schedule post','addPost')}<section class="panel"><div class="calhead"><button class="outline" id="prevMonth">←</button><h2>${calendarMonth.toLocaleDateString('en-PH',{month:'long',year:'numeric'})}</h2><button class="outline" id="nextMonth">→</button></div><div class="calgrid">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=>`<div class="weekday">${x}</div>`).join('')}${cells}</div></section><div class="tip">Tip: Times shown use your device's timezone. Set your device to Philippine Standard Time (Asia/Manila) for PH scheduling.</div>`}
function insights(){return `${heading('Posting insights','Test these posting windows, then improve them with real performance data.')}<div class="metrics insightcards">${metric('Weekday lunch','12–1 PM','Experiment with product photos','☀')}${metric('Weekday evening','6–9 PM','Experiment with new arrivals and Reels','◷')}${metric('Weekend morning','10 AM–12 PM','Experiment with drops and promotions','↗')}</div><section class="panel"><h2>How recommendations improve</h2><p>These are initial hypotheses, not verified best times for Sneaker Turf PH. Record each post’s reach, saves, inquiries and sales, then compare results by day and time. A future Instagram/Facebook Insights integration can automate performance imports where platform access permits.</p><div class="tip">Posting from this calendar is not automatic. Use it to plan and track content until publishing integrations are configured.</div></section>`}
function expenses(){return `${heading('Business expenses','Team operating costs and expense records. Profit reports remain admin-only.','Add expense','addExpense')}<section class="panel"><div class="tablewrap"><table><thead><tr><th>Expense</th><th>Date</th><th>Amount</th><th>Action</th></tr></thead><tbody>${data.expenses.map(e=>`<tr><td><b>${esc(e.title)}</b></td><td>${esc(e.spent_at)}</td><td>${peso(e.amount)}</td><td><button class="outline" data-edit-expense="${e.id}">Edit</button></td></tr>`).join('')||`<tr><td colspan="3">${empty('No expenses recorded')}</td></tr>`}</tbody></table></div></section>`}
function team(){return `${heading('Team access','Approve staff emails and disable staff access when needed.','Approve staff email','addInvite')}<section class="panel"><h2>Active accounts</h2><div class="tablewrap"><table><thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>${data.members.map(m=>`<tr><td>${esc(m.email)}</td><td>${esc(m.role)}</td><td>${m.active?'Active':'Disabled'}</td><td>${m.role==='staff'?`<button class="outline" data-member="${m.user_id}" data-active="${!m.active}">${m.active?'Disable':'Enable'}</button>`:'Owner'}</td></tr>`).join('')}</tbody></table></div><h2>Approved invitations</h2><div class="tablewrap"><table><thead><tr><th>Email</th><th>Status</th></tr></thead><tbody>${data.invites.map(i=>`<tr><td>${esc(i.email)}</td><td>${i.active?'Approved':'Disabled'}</td></tr>`).join('')||`<tr><td colspan="2">${empty('No invitations yet')}</td></tr>`}</tbody></table></div><p class="muted">Approve an email, then ask the staff member to sign up using that exact email. If they registered before approval, contact the administrator to complete account activation in Supabase.</p></section>`}
function render(){document.getElementById('sr')?.cleanup();if(!member)return;if(!admin()&&['team','storefront','reports'].includes(tab))tab='dashboard';let content={dashboard,inventory,sales,calendar,insights,expenses,team,reports:()=>'<section id="sr"></section>',storefront:()=>'<section id="storefront"></section>'}[tab]();layout(content);bind();
 if(tab==='reports')mountSales(document.getElementById('sr'),db);
 if(tab==='storefront')mountStorefront(document.getElementById('storefront'),{db,inventory:data.inventory,esc,preview:localAnalytics})}
function showModal(title,body,submit){document.getElementById('modal').innerHTML=`<div class="overlay" id="overlay"><div class="dialog"><div class="dialoghead"><h2>${title}</h2><button class="x" id="close">×</button></div><form id="modalForm">${body}<div class="actions"><button type="button" class="outline" id="cancel">Cancel</button><button type="submit" class="primary">Save</button></div></form></div></div>`;document.getElementById('close').onclick=document.getElementById('cancel').onclick=closeModal;document.getElementById('overlay').onclick=e=>{if(e.target.id==='overlay')closeModal()};document.getElementById('modalForm').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;let btn=e.target.querySelector('[type=submit]');btn.disabled=true;try{const afterSave=await submit(new FormData(e.target));closeModal();await fetchAll();render();if(typeof afterSave==='function')await afterSave();else alertMsg('Saved successfully')}catch(err){alertMsg(err.message,true)}finally{busy=false;btn.disabled=false}}}
function closeModal(){
 const root=document.getElementById('modal');
 if(root)root.innerHTML='';
 const current=new URL(location.href);
 if(current.searchParams.has('box')){
  current.searchParams.delete('box');
  history.replaceState(null,'',current);
 }
}
// Wikimedia Commons is a free, best-effort image source, not an authoritative SKU catalog.
// Never save an image without the user explicitly selecting/confirming it.
async function lookupSkuImages(sku){
 const code=String(sku||'').trim().toUpperCase().replace(/\s+/g,'-');
 if(code.length<5)return [];
 const endpoint=new URL('https://commons.wikimedia.org/w/api.php');
 endpoint.searchParams.set('action','query');endpoint.searchParams.set('generator','search');
 endpoint.searchParams.set('gsrsearch',`file:"${code}"`);endpoint.searchParams.set('gsrnamespace','6');
 endpoint.searchParams.set('gsrlimit','12');endpoint.searchParams.set('prop','imageinfo');
 endpoint.searchParams.set('iiprop','url|mime');endpoint.searchParams.set('iiurlwidth','500');
 endpoint.searchParams.set('format','json');endpoint.searchParams.set('origin','*');
 const response=await fetch(endpoint,{signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Image lookup is temporarily unavailable.');
 const result=await response.json();
 return Object.values(result.query?.pages||{}).filter(p=>{
   const info=p.imageinfo?.[0];
   return info?.mime?.startsWith('image/')&&
     p.title.toUpperCase().replace(/[^A-Z0-9]/g,'').includes(code.replace(/[^A-Z0-9]/g,''));
 }).map(p=>({title:p.title,url:p.imageinfo[0].thumburl||p.imageinfo[0].url,original:p.imageinfo[0].descriptionurl})).slice(0,6);
}
function inventoryForm(item){
 showModal(item?'Edit sneaker':'Add sneaker',`${field('Model','model','text',`value="${esc(item?.model||'')}"`)}${field('SKU / box code','sku','text',`value="${esc(item?.sku||'')}"`)}
 <div class="sku-lookup"><div class="sku-lookup-head"><b>Product image lookup</b><button type="button" class="outline" id="lookupSku">Find image by SKU</button></div>
 <div id="imageLookupStatus" class="image-lookup-status">First checks images already verified in your inventory, then searches Wikimedia Commons.</div>
 <div class="sku-fallback"><a id="googleImageSearch" target="_blank" rel="noopener noreferrer">Search Google Images ↗</a><a id="bingImageSearch" target="_blank" rel="noopener noreferrer">Search Bing Images ↗</a></div>
 <label>Upload your own sneaker photo (optional)<input type="file" id="shoeUpload" accept="image/jpeg,image/png,image/webp" /></label>
 <small>JPG, PNG or WebP, up to 5 MB. Uploaded photos are publicly viewable; avoid personal information in photos.</small>
 <label>Verified image URL (optional)<input type="url" id="manualImageUrl" placeholder="https://... (paste an image URL you may use)" /></label>
 <label class="sku-confirm"><input type="checkbox" id="confirmImage" /> I have verified the SKU, colorway, and permission to use this image.</label>
 <div id="imageCandidates" class="image-candidates"></div>
 <input type="hidden" name="image_url" value="${esc(item?.image_url||'')}">
 <div id="selectedImage">${item?.image_url?`<img class="selected-shoe" src="${esc(item.image_url)}" alt="Saved shoe image"><button class="outline" type="button" id="clearImage">Remove image</button>`:''}</div>
 <small>Verify the colorway before selecting. Images are not generated or guaranteed to match.</small></div>
 <label>Stock location<select name="location" required><option value="Warehouse" ${stockLocation(item||{})==='Warehouse'?'selected':''}>Warehouse</option><option value="COP Garden" ${stockLocation(item||{})==='COP Garden'?'selected':''}>COP Garden (Consignment)</option></select></label>
 <div class="formrow">${field('Size','size','text',`value="${esc(item?.size||'')}"`)}${field('Quantity','quantity','number',`min="0" value="${item?.quantity??1}"`)}</div>
 <div class="formrow">${field('Cost (₱)','cost','number',`min="0" step="0.01" value="${item?.cost??''}"`)}${field('Selling price (₱)','price','number',`min="0" step="0.01" value="${item?.price??''}"`)}</div>${field('Supplier','supplier','text',`value="${esc(item?.supplier||'')}"`)}<label>Notes<textarea name="notes">${esc(item?.notes||'')}</textarea></label>`,async f=>{
 let row=Object.fromEntries(f);row.quantity=Number(row.quantity);row.cost=Number(row.cost);row.price=Number(row.price);
 if(!item)row.created_by=session.user.id;
 const delta=row.quantity-Number(item?.quantity??0);
 if(delta<0&&!confirm('This adjustment retires the '+(-delta)+' highest available box number(s) for this row. For a sale, cancel and scan the actual label. Continue?'))throw Error('Stock unchanged.');
 const q=item?db.from('inventory').update(row).eq('id',item.id).eq('quantity',item.quantity):db.from('inventory').insert(row);
 const {data:saved,error}=await q.select('id').maybeSingle();
 if(error)throw error;
 if(!saved)throw Error('Stock changed. Reopen inventory and check the quantity.');
 if(delta>0)return ()=>boxes.labels(saved.id,delta);
 });
 const form=document.getElementById('modalForm');
 const status=form.querySelector('#imageLookupStatus');
 const candidates=form.querySelector('#imageCandidates');
 const selected=form.querySelector('#selectedImage');
 const imageInput=form.querySelector('[name=image_url]');
 const manualInput=form.querySelector('#manualImageUrl');
 const confirmInput=form.querySelector('#confirmImage');
 const skuField=form.querySelector('[name=sku]');
 const uploadInput=form.querySelector('#shoeUpload');
 let pendingPhoto=null;
 uploadInput.addEventListener('change',()=>{
  const file=uploadInput.files?.[0];pendingPhoto=null;
  if(!file)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){uploadInput.value='';status.textContent='Choose a JPG, PNG or WebP photo under 5 MB.';return}
  pendingPhoto=file;imageInput.value='';confirmInput.checked=false;
  selected.replaceChildren();const img=document.createElement('img');img.className='selected-shoe';img.alt='Photo preview';img.src=URL.createObjectURL(file);img.onload=()=>URL.revokeObjectURL(img.src);selected.append(img);
  status.textContent='Photo ready. Confirm the correct SKU and colorway, then save to upload.';
 });
 const refreshLinks=()=>{const term=[skuField.value.trim(),form.querySelector('[name=model]').value.trim(),'sneaker'].filter(Boolean).join(' ');form.querySelector('#googleImageSearch').href='https://www.google.com/search?tbm=isch&q='+encodeURIComponent(term);form.querySelector('#bingImageSearch').href='https://www.bing.com/images/search?q='+encodeURIComponent(term)};
 refreshLinks();skuField.addEventListener('input',refreshLinks);
 const knownImage=()=>verifiedSkuImage(skuField.value);
 if(!item?.image_url && knownImage()){imageInput.value=knownImage();status.textContent='A previously verified photo is available for this SKU. Confirm the colorway before saving.'}
 manualInput.addEventListener("change",()=>{const url=manualInput.value.trim();if(!url)return;if(!url.startsWith("https://")){status.textContent="Image URL must begin with https://";return}pendingPhoto=null;uploadInput.value='';imageInput.value=url;confirmInput.checked=false;showSelected();status.textContent="External image selected. Confirm its SKU, colorway and usage rights before saving."});
 const formSave=form.onsubmit;
 form.onsubmit=async e=>{
  e.preventDefault();
  if((pendingPhoto||imageInput.value && imageInput.value!==item?.image_url)&&!confirmInput.checked){alertMsg('Confirm the SKU, colorway and permission to use the image before saving.',true);return}
  if(pendingPhoto){
   const saveButton=form.querySelector('[type=submit]');if(saveButton)saveButton.disabled=true;
   try{
    const file=pendingPhoto;
    const ext=({ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp' })[file.type];
    const safeSku=skuKey(skuField.value).replace(/[^A-Z0-9-]/g,'').slice(0,45)||'UNKNOWN';
    const path=`${safeSku}/${crypto.randomUUID()}.${ext}`;
    const {error}=await db.storage.from('sneaker-images').upload(path,file,{contentType:file.type,upsert:false});
    if(error)throw error;
    const {data:publicData}=db.storage.from('sneaker-images').getPublicUrl(path);
    imageInput.value=publicData.publicUrl;pendingPhoto=null;
    // The uploaded image remains in Storage if the inventory save subsequently fails.
   }catch(err){alertMsg('Photo upload failed: '+err.message,true);return}
   finally{if(saveButton)saveButton.disabled=false}
  }
  return formSave(e);
 };
 const showSelected=()=>{selected.innerHTML=imageInput.value?`<img class="selected-shoe" src="${esc(imageInput.value)}" alt="Selected shoe"><button type="button" class="outline" id="clearImage">Remove image</button>`:'';selected.querySelector('#clearImage')?.addEventListener('click',()=>{imageInput.value='';pendingPhoto=null;uploadInput.value='';showSelected()})};
 showSelected();
 async function search(){
  const sku=form.querySelector('[name=sku]').value.trim();
  candidates.innerHTML='';if(sku.length<5){status.textContent='Enter a complete SKU first.';return}
  const known=knownImage();
  if(known){pendingPhoto=null;uploadInput.value='';imageInput.value=known;confirmInput.checked=false;showSelected();status.textContent='Reused a previously verified image from your inventory. Confirm the colorway before saving.';return}
  status.textContent='Searching Wikimedia Commons for matching SKU images…';
  try{
   const results=await lookupSkuImages(sku);
   status.textContent=results.length?`Found ${results.length} possible match(es). Confirm the correct shoe and colorway.`:'No matching image in the free catalog. Use the image-search links, then paste a permitted image URL, or save without a photo.';
   candidates.innerHTML=results.map((r,i)=>`<button type="button" class="image-option" data-image-index="${i}" title="${esc(r.title)}"><img src="${esc(r.url)}" alt="${esc(r.title)}" loading="lazy"><span>${esc(r.title.replace(/^File:/,''))}</span></button>`).join('');
   candidates.querySelectorAll('[data-image-index]').forEach(b=>b.onclick=()=>{pendingPhoto=null;uploadInput.value='';imageInput.value=results[Number(b.dataset.imageIndex)].url;confirmInput.checked=false;showSelected();status.textContent='Image selected. Save sneaker to confirm.'});
  }catch(err){status.textContent=err.message||'Image lookup failed. You can still save the sneaker.'}
 }
 form.querySelector('#lookupSku').onclick=search;
 let delay;form.querySelector('[name=sku]').addEventListener('input',()=>{clearTimeout(delay);delay=setTimeout(search,850)});
}

function saleForm(){
 const available=data.inventory.filter(i=>Number(i.quantity)>0);
 if(!available.length)return alertMsg('Add inventory with available stock first.',true);
 const locationOptions='<option value="Warehouse">Warehouse</option><option value="COP Garden">COP Garden (Consignment)</option>';
 showModal('Record sale',`
  <label>Stock location<select id="saleLocation" name="stock_location">${locationOptions}</select></label>
  <label class="sale-search">Sneaker
   <input type="search" id="saleSearch" placeholder="Search by model, SKU or size" autocomplete="off" aria-controls="saleInventory" aria-describedby="saleCount">
  </label>
  <div id="saleCount" role="status"></div>
  <div id="saleInventory" role="radiogroup" aria-label="Available sneakers"></div>
  <div class="formrow">${field('Quantity','quantity','number','min="1" value="1"')}<label>Sales channel<select name="channel"><option>Instagram</option><option>Facebook</option><option>Walk-in</option><option>TikTok</option><option>Other</option></select></label></div>
  <div id="boxChoice" hidden></div>
  <label>Actual selling price per pair (₱) <small>Optional — leave blank for list price</small><input name="unit_price" type="number" min="0" step="0.01" placeholder="Use list price" /></label>`,async f=>{
 const item=data.inventory.find(i=>String(i.id)===f.get('inventory_id'));
 if(!item||stockLocation(item)!==f.get('stock_location'))throw Error('Please select a valid sneaker for the chosen stock location.');
 const quantity=Number(f.get('quantity'));
 if(!Number.isInteger(quantity)||quantity<1||quantity>Number(item.quantity))throw Error('Quantity exceeds the stock available at this location.');
 const ids=f.getAll('box');
 if(ids.length!==quantity)throw Error('Select one box number for each pair.');
 await boxes.sell(item,ids,f);
 });
 const form=document.getElementById('modalForm');
 const locationSelect=form.querySelector('#saleLocation');
 const search=form.querySelector('#saleSearch');
 const results=form.querySelector('#saleInventory');
 const count=form.querySelector('#saleCount');
 const save=form.querySelector('[type="submit"]');
 const quantity=form.elements.quantity;
 const picker=boxes.bindPicker(form);
 const normalize=value=>String(value??'').toLowerCase().replace(/[\s-]+/g,'');
 function update(){
  picker.clear();
  const stock=available.filter(i=>stockLocation(i)===locationSelect.value);
  const terms=search.value.trim().toLowerCase().replace(/\bus\s+(?=\d)/g,'us').split(/\s+/).map(normalize).filter(Boolean);
  const matches=stock.filter(i=>terms.every(term=>{
   const size=normalize(i.size).replace(/^us/,'');
   if(/^us\d/.test(term))return size===term.slice(2);
   if(/^\d{1,2}(?:\.\d+)?w?$/.test(term)){
    return size===term||i.model.toLowerCase().split(/\s+/).includes(term);
   }
   return normalize(i.model).includes(term)||normalize(i.sku).includes(term);
  }));
  save.disabled=true;
  quantity.removeAttribute('max');
  count.textContent=matches.length
   ? `${matches.length} ${matches.length===1?'match':'matches'} · Select a pair below`
   : stock.length?'No matches. Try another model, SKU or size.':'No available stock at this location.';
  results.innerHTML=matches.map(i=>`
   <label class="sale-pair">
    <input type="radio" name="inventory_id" value="${esc(i.id)}" required>
    <span><strong>${esc(i.model)}</strong><small>${esc(i.sku||'No SKU')} · US ${esc(i.size)}</small></span>
    <span>${peso(i.price)}<small>${esc(i.quantity)} left</small></span>
   </label>`).join('');
  results.scrollTop=0;
 }
 results.addEventListener('change',event=>{
  const item=available.find(i=>String(i.id)===event.target.value&&stockLocation(i)===locationSelect.value);
  if(!item)return;
  quantity.max=item.quantity;
  quantity.value=1;
  picker.choose(item);
 });
 search.addEventListener('keydown',event=>{
  if(event.key==='Enter')event.preventDefault();
  if(event.key==='ArrowDown'){
   event.preventDefault();
   (results.querySelector(':checked')||results.querySelector('input'))?.focus();
  }
 });
 search.addEventListener('input',update);
 locationSelect.addEventListener('change',update);
 update();
 search.focus();
}
function postForm(item){showModal(item?'Edit content':'Schedule content',`${field('Post title','title','text',`value="${esc(item?.title||'')}"`)}<div class="formrow"><label>Platform<select name="platform">${['Instagram','Facebook','Both'].map(x=>`<option ${item?.platform===x?'selected':''}>${x}</option>`).join('')}</select></label><label>Format<select name="format">${['Post','Reel','Story','Carousel','Live'].map(x=>`<option ${item?.format===x?'selected':''}>${x}</option>`).join('')}</select></label></div>${field('Schedule (PH local time)','scheduled_at','datetime-local',`value="${localInput(item?.scheduled_at||new Date())}"`)}<label>Status<select name="status">${['Planned','Published','Cancelled'].map(x=>`<option ${item?.status===x?'selected':''}>${x}</option>`).join('')}</select></label><label>Caption / notes<textarea name="caption">${esc(item?.caption||'')}</textarea></label>`,async f=>{let row=Object.fromEntries(f);row.scheduled_at=new Date(row.scheduled_at).toISOString();if(!item)row.created_by=session.user.id;let {error}=await (item?db.from('posts').update(row).eq('id',item.id):db.from('posts').insert(row));if(error)throw error})}
function expenseForm(item){showModal(item?'Edit expense':'Add expense',`${field('Expense description','title','text',`value="${esc(item?.title||'')}"`)}${field('Amount (₱)','amount','number',`min="0" step="0.01" value="${item?.amount??''}"`)}${field('Date','spent_at','date',`value="${item?.spent_at||new Date().toLocaleDateString('en-CA')}"`)}`,async f=>{let row=Object.fromEntries(f);row.amount=Number(row.amount);if(!item)row.created_by=session.user.id;let {error}=await (item?db.from('expenses').update(row).eq('id',item.id):db.from('expenses').insert(row));if(error)throw error})}
function inviteForm(){showModal('Approve staff email',`${field('Staff email','email','email')}<p class="muted">The staff member can then sign up using this email. Only staff permissions will be granted.</p>`,async f=>{let email=String(f.get('email')).trim().toLowerCase();let {error}=await db.from('invites').upsert({email,role:'staff',active:true});if(error)throw error})}
function bind(){
 document.getElementById('boxLabels')?.addEventListener('click',()=>boxes.labels(null,null,document.getElementById('locationFilter').value));
 document.getElementById('inventoryRows')?.addEventListener('click',e=>{
   const button=e.target.closest('[data-labels]');
   if(button)boxes.labels(button.dataset.labels);
 });
 document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{tab=b.dataset.go;render()});document.getElementById('addInventory')?.addEventListener('click',()=>inventoryForm());document.getElementById('addSale')?.addEventListener('click',saleForm);document.getElementById('addPost')?.addEventListener('click',()=>postForm());document.getElementById('addExpense')?.addEventListener('click',()=>expenseForm());document.querySelectorAll('[data-edit-expense]').forEach(b=>b.onclick=()=>expenseForm(data.expenses.find(e=>e.id===b.dataset.editExpense))); document.getElementById('addInvite')?.addEventListener('click',inviteForm);document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>inventoryForm(data.inventory.find(i=>i.id===b.dataset.edit)));const filterInventory=()=>{let q=(document.getElementById('search')?.value||'').toLowerCase(),loc=document.getElementById('locationFilter')?.value||'All';document.getElementById('inventoryRows').innerHTML=inventoryRows(data.inventory.filter(i=>(loc==='All'||stockLocation(i)===loc)&&[i.model,i.sku,i.size].some(v=>String(v||'').toLowerCase().includes(q))),document.getElementById('stockFilter').value);document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>inventoryForm(data.inventory.find(i=>i.id===b.dataset.edit)))};document.getElementById('search')?.addEventListener('input',filterInventory);document.getElementById('stockFilter')?.addEventListener('change',filterInventory);document.getElementById('locationFilter')?.addEventListener('change',filterInventory);document.getElementById('prevMonth')?.addEventListener('click',()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()-1,1);render()});document.getElementById('nextMonth')?.addEventListener('click',()=>{calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);render()});document.querySelectorAll('[data-post]').forEach(b=>b.onclick=()=>postForm(data.posts.find(p=>p.id===b.dataset.post)));document.querySelectorAll('[data-member]').forEach(b=>b.onclick=async()=>{if(!confirm('Change staff access?'))return;let {error}=await db.rpc('set_staff_active',{p_user_id:b.dataset.member,p_active:b.dataset.active==='true'});if(error)alertMsg(error.message,true);else{await fetchAll();render()}})}
async function boot(){if(!configured){login();return}let {data:{session:s}}=await db.auth.getSession();session=s;if(session)await checkMember();else login();db.auth.onAuthStateChange((event,s)=>{if(event==='SIGNED_IN'&&(!session||session.user.id!==s?.user.id)){session=s;setTimeout(checkMember,0)}else if(event==='SIGNED_OUT'){session=null;member=null;login()}});db.channel('business-updates').on('postgres_changes',{event:'*',schema:'public',table:'inventory'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'sales'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'posts'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'expenses'},refresh).subscribe()}
let refreshTimer;function refresh(){clearTimeout(refreshTimer);refreshTimer=setTimeout(async()=>{if(member&&!busy){const report=document.getElementById('sr');report?.refresh();await fetchAll();if(document.getElementById('sr'))return;if(!document.querySelector('#modal .dialog'))render()}},500)}
boot();

import { email, str, url, int, money, uuid, admin, actor, audit, check } from './core.mjs'
import { parse } from 'csv-parse/sync'

export const labels = ['Warehouse', 'COP Garden']
export async function products(d, owner = false) {
  const list = await d.rows(`select p.*,coalesce(photos.urls,'{}') as images, coalesce(stats.sold,0)::int sold
 from products p
 left join lateral(select array_agg(url order by position) urls from photos where product=p.id) photos on true
 left join lateral(select sum(s.quantity) sold from public.sales s join public.inventory i on i.id=s.inventory_id where i.shop_product=p.id and s.voided_at is null) stats on true
 ${owner ? '' : 'where not p.archived'} order by p.featured desc,p.created desc,p.title`)
  const vars = await d.rows(`select id,shop_product,sku,upper(trim(size)) as size,price::float8,quantity,image_url
 ${owner ? ',cost::float8,location,shop_online,updated_at,model,(select count(*)::int from public.inventory_boxes b where b.inventory_id=inventory.id and b.shop_held) reserved,(select coalesce(sum(s.quantity),0)::int from public.sales s where s.inventory_id=inventory.id and voided_at is null) sold' : ''}
 from public.inventory ${owner ? '' : 'where shop_online'} order by price,created_at,id`)
  const map = new Map(list.map((p) => [p.id, { ...p, variants: [] }]))
  for (const v of vars) {
    const p = map.get(v.shop_product)
    if (!p) continue
    if (
      v.image_url &&
      URL.canParse(v.image_url) &&
      /^https:\/\//.test(v.image_url) &&
      !p.images.includes(v.image_url) &&
      !p.images.length
    )
      p.images.push(v.image_url)
    if (owner) v.physical = v.quantity + v.reserved
    p.variants.push(v)
  }
  return [...map.values()].filter((p) => owner || p.variants.length)
}
export async function productSave(d, b, importing = false) {
  admin(d.u)
  const code = str(b.code, 80).toUpperCase(),
    title = str(b.title, 190),
    brand = str(b.brand, 60),
    category = str(b.category, 60)
  await d.rows('insert into brands values($1) on conflict do nothing', brand)
  await d.rows('insert into categories values($1) on conflict do nothing', category)
  const old = await d.one('select * from products where code=$1 for update', code)
  check(!old || old.id === b.id || importing, 'That SKU already exists. Edit its sizes instead.')
  check(!b.id || b.id === old?.id, 'SKU is fixed for an existing listing. Duplicate it to use another code.')
  if (b.updated && old)
    check(new Date(b.updated).getTime() === old.updated.getTime(), 'Product changed. Refresh and try again.', 409)
  const id =
    old?.id || (await d.one('insert into products(code,title) values($1,$2) returning id', code, title)).id
  if (!importing || !old) {
    await d.rows(
      `update products set title=$2,brand=$3,category=$4,colorway=$5,description=$6,condition=$7,authenticity=$8,featured=$9,archived=$10,updated=clock_timestamp() where id=$1`,
      id,
      title,
      brand,
      category,
      str(b.colorway, 140, false),
      str(b.description, 4000, false),
      str(b.condition, 180, false),
      str(b.authenticity, 700, false),
      !!b.featured,
      !!b.archived,
    )
    const images = b.images || []
    check(Array.isArray(images) && images.length <= 12, 'Use up to 12 photos.')
    await d.rows('delete from photos where product=$1', id)
    for (let [i, src] of images.entries()) {
      const link = url(src, true)
      check(link)
      if (link.startsWith('/'))
        check(await d.one("select 1 from media where scope='product' and id=$1", link.split('/').pop()))
      await d.rows('insert into photos values($1,$2,$3)', id, link, i)
    }
  }
  await actor(d, str(b.reason, 140, false) || 'Product edit')
  check(Array.isArray(b.variants) && b.variants.length <= 200, 'Check variants.')
  for (const v of b.variants) {
    const size = str(v.size, 16).toUpperCase(),
      loc = str(v.location)
    check(labels.includes(loc), 'Choose a stock location.')
    const q = int(v.quantity, 500),
      price = money(v.price) / 100,
      cost = money(v.cost) / 100
    const online = v.shop_online !== false
    check(price > 0 || !online, 'Set a positive retail price before publishing.')
    if (v.id) {
      const curr = await d.one(
        'select * from public.inventory where id=$1 and shop_product=$2 for update',
        uuid(v.id),
        id,
      )
      check(
        curr && curr.quantity === v.original && new Date(v.updated_at).getTime() === curr.updated_at.getTime(),
        'Stock changed. Refresh before saving.',
        409,
      )
      if (curr.size.trim().toUpperCase() !== size || curr.location !== loc)
        check(
          !(await d.one(
            'select id from public.inventory where shop_product=$1 and upper(trim(size))=$2 and location=$3 and id<>$4',
            id,
            size,
            loc,
            v.id,
          )),
          'Existing size at this location. Adjust its quantity directly.',
        )
      await d.rows(
        'update public.inventory set size=$2,location=$3,quantity=$4,price=$5,cost=$6,shop_online=$7,updated_at=clock_timestamp() where id=$1',
        v.id,
        size,
        loc,
        q,
        price,
        cost,
        online,
      )
    } else {
      check(
        !(await d.one(
          'select id from public.inventory where shop_product=$1 and upper(trim(size))=$2 and location=$3',
          id,
          size,
          loc,
        )),
        'Existing size at this location. Adjust its quantity directly.',
      )
      await d.rows(
        `insert into public.inventory(model,sku,size,location,quantity,price,cost,shop_online,created_by,image_url)
    values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        title,
        code,
        size,
        loc,
        q,
        price,
        cost,
        online,
        d.u.member_id,
        b.images?.[0]?.startsWith('https:') ? url(b.images[0]) : null,
      )
    }
  }
  await audit(d, old ? 'Updated product' : 'Added product', code)
  return { id }
}
export async function adminActions(d, path, b) {
  admin(d.u)
  if (path === 'note') {
    await d.rows(
      'insert into notes values($1,$2) on conflict(email) do update set note=excluded.note',
      email(b.email),
      str(b.note, 3000, false),
    )
    await audit(d, 'Customer note')
    return {}
  }
  if (path === 'product') return productSave(d, b)
  if (path === 'taxonomy') {
    const table = b.type === 'brand' ? 'brands' : 'categories'
    await d.rows('insert into ' + table + ' values($1) on conflict do nothing', str(b.name, 60))
    await audit(d, table, b.name)
    return {}
  }
  if (path === 'import') {
    /** @type {Record<string,string>[]} */
    let data
    try {
      data = parse(str(b.csv, 500000), { columns: true, skip_empty_lines: true, trim: true, bom: true })
    } catch {
      check(false, 'Could not parse CSV. Check the header and quotes.')
    }
    check(data.length && data.length <= 150, 'Import 1–150 new variants at a time.')
    for (const row of data)
      await productSave(
        d,
        {
          ...row,
          variants: [{ ...row, id: null }],
          id: null,
          featured: false,
          archived: false,
          images: row.image ? [row.image] : [],
        },
        true,
      )
    return { message: 'Imported ' + data.length + ' variants.' }
  }
  if (path === 'sale') {
    await actor(d, 'Manual sale')
    const v = await d.one(
      'select model,sku,size,location,price::float8 from public.inventory where id=$1 for update',
      uuid(b.variant),
    )
    check(v && Array.isArray(b.boxes) && b.boxes.length, 'Select a box.')
    await d.one(
      'select public.record_box_sale($1,$2::uuid[],$3::jsonb,$4,$5)',
      b.variant,
      b.boxes.map(uuid),
      JSON.stringify(v),
      str(b.channel, 45),
      money(b.price) / 100,
    )
    await audit(d, 'Manual sale', b.variant)
    return {}
  }
  if (path === 'summary') {
    const inventory = await products(d, true)
    return {
      inventory,
      serverTime: (await d.one('select business_time() t')).t,
      brands: await d.rows('select name from brands order by name'),
      categories: await d.rows('select name from categories order by name'),
      boxes: await d.rows(
        'select id,inventory_id,box_number from public.inventory_boxes where sale_id is null and retired_at is null order by box_number',
      ),
      totals: await d.one(`select coalesce(sum(unit_price*quantity),0) revenue, coalesce(sum(quantity),0) sold,
    coalesce(sum((unit_price-unit_cost)*quantity),0) profit from public.sales where voided_at is null`),
      chart:
        await d.rows(`select sold_at::date::text as "day",date_trunc('week',sold_at)::date::text as "week",date_trunc('month',sold_at)::date::text as "month",
   sum(quantity*unit_price) revenue from public.sales where voided_at is null group by 1,2,3 order by 1 desc limit 366`),
      sales: await d.rows(
        'select model,size,quantity,channel,unit_price,sold_at from public.sales where voided_at is null order by sold_at desc limit 30',
      ),
      movements: await d.rows('select * from movements order by id desc limit 250'),
      audit: await d.rows('select * from audit order by id desc limit 100'),
      settings: (await d.one('select config from settings')).config,
      orders: await d.rows(
        `select o.id,o.ref,o.state,o.payment,o.address,o.total,o.created,o.stock,o.expires,o.courier,o.waybill,
          o.method->>'type' as method,o.assistance_at,o.resolved_at,
          (select json_agg(json_build_object('title',title,'size',size,'qty',qty,'image',image)) from
           (select title,size,image,count(*) qty from lines where purchase=o.id group by title,size,image) l) as items,
          pay.reference,pay.proof,pay.submitted
          from orders o left join lateral (select reference,proof,submitted from payments where purchase=o.id and proof is not null order by submitted desc limit 1) pay on true order by created desc`,
      ),
      customers:
        await d.rows(`with people as (select email from accounts where verified and member_id is null union select address->>'email' from orders)
   select p.email,coalesce(max(a.name),(array_agg(o.address->>'name' order by o.created desc))[1]) name,
   (array_agg(o.address->>'mobile' order by o.created desc))[1] mobile,count(o.id)::int orders,
   coalesce(sum(o.total) filter(where o.payment='Paid' and o.stock='sold'),0) spent,n.note
   from people p left join orders o on o.address->>'email'=p.email left join accounts a on a.email=p.email left join notes n on n.email=p.email group by p.email,n.note`),
      requests: await d.rows('select * from requests order by created desc'),
      offers: await d.rows('select * from offers order by starts desc'),
      reviews: await d.rows(
        'select r.*,p.title from reviews r join products p on p.id=r.product order by r.created desc',
      ),
      unsent: (await d.one('select count(*) from outbox where sent is null')).count,
    }
  }
  check(false, 'Unknown tool', 404)
}

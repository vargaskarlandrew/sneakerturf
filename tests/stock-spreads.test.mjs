import test from 'node:test'
import assert from 'node:assert/strict'
import { nextSpread, stockSpreads } from '../shop/web/landing.js'

const shoe = (id, title, qty) => ({ id, code: id, brand: 'Adidas', title, qty, images: [id + '.webp'] })
const red = shoe('KK3677', 'Adizero Evo SL Ruby', 1)
const blue = shoe('KK3680', 'Adizero Evo SL Blue', 1)
const white = shoe('white', 'Adizero Evo SL White', 6)
const black = shoe('black', 'Adizero Evo SL Black', 8)
const green = shoe('green', 'Adidas Samba Green', 10)
const tan = shoe('tan', 'Adidas Samba Tan', 4)
const stock = (p) => p.qty
const pairs = [green, tan, red, white, blue, black]
const first = (products, seen = [], pinned = []) =>
  stockSpreads(products, stock, seen, pinned)[0]?.photos.map((p) => p.id)

test('The opening pair gives way to a different model and then fresh colors', () => {
  const firstVisit = first(pairs)
  assert.deepEqual(firstVisit, [red.id, blue.id])
  const second = first(pairs, firstVisit)
  assert.deepEqual(second, [green.id, tan.id])
  assert.deepEqual(first(pairs, [...firstVisit, ...second]), [black.id, white.id])
})

test('Stock updates keep the current pair until a color sells out or loses its photo', () => {
  const current = [red.id, blue.id]
  assert.deepEqual(first(pairs, current, current), current)
  const afterSale = pairs.map((p) => (p === red ? { ...p, qty: 0 } : p))
  assert.deepEqual(first(afterSale, [], current), [blue.id, black.id])
  assert.deepEqual(first([red, { ...blue, images: [] }, green, tan], [], current), [green.id, tan.id])
  assert.equal(first([red, { ...blue, qty: 0 }]), undefined)
  assert.equal(first([]), undefined)
})

test('A new two-color model can enter the rotation without a SKU mapping', () => {
  const model = ['A', 'B'].map((colorway) => ({ ...shoe(colorway, 'Future Runner', 1), colorway }))
  assert.deepEqual(
    first(
      [...pairs, ...model],
      pairs.map((p) => p.id),
    ),
    ['A', 'B'],
  )
})

test('The next slide favors a different model, then fresh colors when it returns', () => {
  const current = first(pairs)
  const next = nextSpread(pairs, stock, current, current).photos.map((p) => p.id)
  assert.deepEqual(next, [green.id, tan.id])
  const seen = [...current, ...next]
  assert.deepEqual(
    nextSpread(pairs, stock, seen, next).photos.map((p) => p.id),
    [black.id, white.id],
  )
  assert.equal(nextSpread([green, tan], stock, next, next), undefined)
  assert.ok(nextSpread([red, blue, white], stock, current, current).photos.includes(white))
})

test('Sold-out and missing photos cannot advance the banner to an incomplete collection', () => {
  const current = [red.id, blue.id]
  const choose = (candidate) => nextSpread([red, blue, green, candidate], stock, current, current)
  assert.equal(choose({ ...tan, qty: 0 }), undefined)
  assert.equal(choose({ ...tan, images: [] }), undefined)
  assert.equal(choose(tan).model, 'Adidas Samba')
})

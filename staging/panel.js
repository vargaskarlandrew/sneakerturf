import { esc as e, select, toast } from '/ui/shared.js'
export function mount(node, s, refresh, sale) {
  const boxes = s.inventory.flatMap((p) =>
    p.variants.flatMap((v) =>
      s.boxes
        .filter((b) => b.inventory_id === v.id)
        .map((b) => [
          b.id,
          'ST-' + String(b.box_number).padStart(6, '0') + ' · ' + p.title + ' · US ' + v.size + ' · ' + v.location,
        ]),
    ),
  )
  const box = location.hash.split('/')[1]
  const unpaid = s.orders.filter(
    (o) => o.state === 'Awaiting Payment' && o.payment === 'Awaiting Payment' && o.stock === 'held',
  )
  node.innerHTML = `<div class="flow"><p>Simulations only. Use fictitious details. Never send money or upload real receipts.</p>
 <div class="tools"><button class="dark" data-task="order">Generate sample order</button><button class="outline" data-task="customer">Generate test customer</button></div>
 ${
   unpaid.length
     ? select(
         'unpaid',
         'Unpaid order',
         unpaid.map((o) => o.ref),
       ) + '<button class="outline" data-task="expire">Simulate reservation expiration</button>'
     : '<p>No unpaid transfers to expire. Generate an order first.</p>'
 }
 <h3>Test box labels</h3>
 ${box && !boxes.some(([id]) => id === box) ? '<p>This test box is no longer available.</p>' : ''}
 ${boxes.length ? select('label', 'Available pair', boxes, box) + '<div id="label"></div>' : 'No available pairs.'}
 <h3>Restore staging</h3>
 <p>A full reset restores sample stock, QR labels, promotions and settings. It clears orders, proofs, reservations, sales, carts and additional customers. Both admins are preserved. Pause both testers first.</p>
 <div class="tools"><button class="outline" data-task="defaults">Restore default settings</button><button class="dark" data-task="reset">Reset Staging Data</button></div></div>`
  const label = node.querySelector('[name=label]')
  if (label) {
    label.onchange = () => {
      const id = label.value
      node.querySelector('#label').innerHTML =
        '<p>' +
        e(label.selectedOptions[0].text) +
        '</p><img width="220" alt="Staging QR" src="/lab/box/' +
        id +
        '"><div><button class="outline">Record test sale for this box</button></div>'
      node.querySelector('#label button').onclick = () => sale(id)
    }
    label.onchange()
  }
  node.querySelectorAll('[data-task]').forEach(
    (button) =>
      (button.onclick = async () => {
        const task = button.dataset.task,
          ref = node.querySelector('[name=unpaid]')?.value
        if (
          !confirm(
            task === 'reset'
              ? 'Clear all simulated orders, payments, reservations, sales, inventory and content and restore the original fixtures? This cannot be undone.'
              : button.textContent + (task === 'expire' ? ' ' + ref : '') + '?',
          )
        )
          return
        button.disabled = true
        try {
          const r = await fetch('/lab/run', {
            method: 'POST',
            headers: { 'X-Store': '1', 'Content-Type': 'application/json' },
            body: JSON.stringify({ task, ref, confirmed: true }),
          })
          const result = await r.json()
          if (!r.ok) throw Error(result.error)
          await refresh()
          toast(result.message || result.ref || 'Test data updated')
        } catch (err) {
          toast(err.message)
        } finally {
          button.disabled = false
        }
      }),
  )
}

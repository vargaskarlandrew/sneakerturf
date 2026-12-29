export function inventorySize(value) {
  const size = String(value).trim()
  if (size === '7') return '8.5w'
  if (size === '7.5') return '9w'
  return value
}

export function normalizeInventory(rows) {
  for (const row of rows) row.size = inventorySize(row.size)
  return rows
}

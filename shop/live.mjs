// One PostgreSQL listener per service instance. Clients receive no order or inventory data.
export function live(pool) {
  const streams = new Set()
  let client,
    retry,
    closed = false
  const open = async () => {
    retry = null
    try {
      const c = await pool.connect()
      if (closed) {
        c.release(true)
        return
      }
      client = c
      c.once('error', () => {
        if (client === c) {
          client = null
          c.release(true)
          if (!closed) retry = setTimeout(open, 5000)
        }
      })
      c.on('notification', () => {
        for (const r of streams) r.write('data: refresh\n\n')
      })
      await c.query('listen turf_changes')
    } catch {
      if (client) {
        client.release(true)
        client = null
      }
      if (!closed && !retry) retry = setTimeout(open, 5000)
    }
  }
  open()
  const timer = setInterval(() => {
    for (const r of streams) r.write(': ping\n\n')
  }, 25000)
  return {
    connect(req, res) {
      if (streams.size >= 500) return res.sendStatus(503)
      res.set({
        'Content-Type': 'text/event-stream',
        'X-Accel-Buffering': 'no',
        'Cache-Control': 'no-store, no-transform',
      })
      res.write('retry: 8000\n\n')
      streams.add(res)
      res.on('close', () => streams.delete(res))
    },
    close() {
      closed = true
      clearTimeout(retry)
      clearInterval(timer)
      for (const r of streams) r.end()
      client?.release(true)
      client = null
    },
  }
}

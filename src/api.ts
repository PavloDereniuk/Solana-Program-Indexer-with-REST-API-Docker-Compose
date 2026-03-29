import express from 'express'
import healthRouter from './routes/health'
import txnsRouter from './routes/txns'
import { log } from './logger'

export function createApp() {
  const app = express()

  app.use(express.json())
  app.use(healthRouter)
  app.use(txnsRouter)

  // 404 catch-all
  app.use((_req, res) => {
    res.status(404).json({ error: 'not found' })
  })

  return app
}

export function startApi(port: number) {
  const app = createApp()
  app.listen(port, () => {
    log.info({ port }, 'api listening')
  })
  return app
}

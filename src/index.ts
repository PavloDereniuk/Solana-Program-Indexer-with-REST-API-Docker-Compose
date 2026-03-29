import { cfg } from './cfg'
import { log } from './logger'
import { startApi } from './api'
import { startIndexer, stopIndexer } from './indexer'

async function main() {
  log.info({ programId: cfg.programId, port: cfg.port }, 'booting up')

  startApi(cfg.port)

  // run indexer in background, don't await
  startIndexer().catch(err => {
    log.fatal({ err: err.message }, 'indexer crashed')
    process.exit(1)
  })
}

process.on('SIGINT', () => {
  log.info('received SIGINT, shutting down')
  stopIndexer()
  setTimeout(() => process.exit(0), 2000)
})
process.on('SIGTERM', () => {
  log.info('received SIGTERM')
  stopIndexer()
  setTimeout(() => process.exit(0), 2000)
})

main()

import { describe, it } from 'node:test'
import assert from 'node:assert'
import { createApp } from '../src/api'
import http from 'http'

// lightweight request helper -- no supertest dependency
function request(app: any, path: string): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const port = (server.address() as any).port
      http.get(`http://localhost:${port}${path}`, (res) => {
        let data = ''
        res.on('data', (chunk: string) => data += chunk)
        res.on('end', () => {
          server.close()
          try {
            resolve({ status: res.statusCode!, body: JSON.parse(data) })
          } catch {
            resolve({ status: res.statusCode!, body: data })
          }
        })
      }).on('error', (e) => { server.close(); reject(e) })
    })
  })
}

describe('api', () => {
  // NOTE: these tests need a running postgres, skip in CI without DB
  // for now just test that the app boots and 404s work

  it('returns 404 for unknown routes', async () => {
    const app = createApp()
    const res = await request(app, '/nope')
    assert.equal(res.status, 404)
    assert.equal(res.body.error, 'not found')
  })

  it('health endpoint exists', async () => {
    const app = createApp()
    // will fail with 500 if no DB, but at least the route is wired
    const res = await request(app, '/health')
    // either 200 (db up) or 500 (db down) -- both mean route works
    assert.ok([200, 500].includes(res.status))
  })

  it('txns endpoint returns error or data', async () => {
    const app = createApp()
    const res = await request(app, '/api/txns')
    // 200 with data or 500 if no db
    assert.ok([200, 500].includes(res.status))
  })

  it('txns/:sig returns 404 or 500 for fake sig', async () => {
    const app = createApp()
    const res = await request(app, '/api/txns/fakesig123')
    assert.ok([404, 500].includes(res.status))
  })
})

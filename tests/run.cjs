const http = require('node:http')
const { readFileSync } = require('node:fs')
const { spawn } = require('node:child_process')
const { once } = require('node:events')

const app = readFileSync('Pocket-regnskap.html')
const server = http.createServer((req, res) => {
  if (req.url !== '/') return res.writeHead(404).end()
  res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}).end(app)
})
server.listen(0, '127.0.0.1', async () => {
  const wk = process.argv.includes('wk')
  const suites = ['orders', 'advisor', 'calendar', 'profile', 'workflows', 'receipts']
  if (!wk) suites.push('companies')
  try {
    for (const suite of suites) {
      const child = spawn(process.execPath, ['tests/' + suite + '.cjs', wk ? 'wk' : 'cr'], {
        stdio: 'inherit',
        env: {...process.env, POCKET_TEST_URL: 'http://127.0.0.1:' + server.address().port + '/'}
      })
      const [status] = await once(child, 'exit')
      if (status !== 0) {
        process.exitCode = status || 1
        break
      }
    }
  } finally {
    server.close()
  }
})

import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

// github pages serves the site from /filestory/
const base = '/filestory/'

// puts an exact copy of the original file at data/filings.json, so it can be downloaded.
// it comes from the same file the page reads, so the two can never differ
function downloadableData(): Plugin {
  const read = () => readFileSync('src/data/filings.json')
  return {
    name: 'downloadable-data',
    configureServer(server) {
      server.middlewares.use(`${base}data/filings.json`, (_request, response) => {
        response.setHeader('Content-Type', 'application/json')
        response.end(read())
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'data/filings.json', source: read() })
    },
  }
}

export default defineConfig({
  base,
  plugins: [react(), downloadableData()],
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    testTimeout: 10_000,
  },
})

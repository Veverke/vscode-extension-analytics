/**
 * Keeps the README that ships to the registries in sync with the one on GitHub.
 *
 * The VS Code Marketplace and Open VSX never read this repository's README.md:
 * their "Overview" tab renders the `extension/readme.md` asset that is baked
 * into the .vsix at publish time. `vsce` takes that file from its *working
 * directory*, and this project packages from `extension/` (see the `vsix`
 * script and .github/workflows/release.yml), so the published Overview is
 * whatever `extension/README.md` happens to be. Keeping a separate, shorter
 * copy there is exactly how the Marketplace page ended up showing something
 * different from GitHub.
 *
 * This script removes the drift: `vsce package` runs
 * `extension`'s `vscode:prepublish` script, which calls this file, so every
 * package/publish ships the same README as the repository.
 *
 * Usage:
 *   npm run sync:readme     # README.md -> extension/README.md
 *   npm run check:readme    # exit 1 when the two files differ (CI)
 */
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

const source = resolve(root, 'README.md')
const target = resolve(root, 'extension', 'README.md')

// Git stores LF but a Windows checkout with core.autocrlf hands us CRLF.
// Comparisons run on normalized text so `npm run check:readme` behaves the
// same locally and in CI; the written copy keeps whatever EOL it already uses
// so packaging never produces an EOL-only diff.
const toLf = (text) => text.replace(/\r\n/g, '\n')

function readSource() {
  if (!existsSync(source)) {
    console.error('✗ README.md not found at the repository root')
    process.exit(1)
  }
  return toLf(readFileSync(source, 'utf8'))
}

function check() {
  const expected = readSource()
  const actual = existsSync(target) ? toLf(readFileSync(target, 'utf8')) : ''
  if (actual === expected) {
    console.log('  ✓ extension/README.md matches README.md')
    return
  }
  console.error('✗ extension/README.md is out of sync with README.md')
  console.error(
    '  The Marketplace/Open VSX Overview tab renders the README embedded in'
  )
  console.error(
    '  the .vsix, which is extension/README.md — not the root README.md.'
  )
  console.error('  Regenerate it with: npm run sync:readme')
  process.exit(1)
}

function sync() {
  const text = readSource()
  const existing = existsSync(target) ? readFileSync(target, 'utf8') : ''
  const eol = existing.includes('\r\n') ? '\r\n' : '\n'
  writeFileSync(target, eol === '\n' ? text : text.replace(/\n/g, eol), 'utf8')
  console.log(`  ✓ README.md → extension/README.md (${text.length} bytes)`)
}

if (process.argv.slice(2).includes('--check')) {
  check()
} else {
  sync()
}

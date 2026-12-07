/**
 * Bumps the project version in every file that duplicates it.
 *
 * The version lives in four places and all of them must agree with a release
 * tag, otherwise the release workflow fails: it checks out the tagged revision
 * and compares each of these files against the tag name.
 *
 *   package.json                 (root project)
 *   package-lock.json            (root lockfile, also packages[""].version)
 *   extension/package.json       (the published VSIX manifest)
 *   extension/package-lock.json  (extension lockfile, also packages[""].version)
 *
 * Usage:
 *   npm run release:bump -- 2.0.2
 *
 * Then commit the bump and tag *that* commit (see the printed next steps).
 */
import { readFileSync, writeFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

const FILES = [
  'package.json',
  'package-lock.json',
  'extension/package.json',
  'extension/package-lock.json',
]

// Plain semver plus optional pre-release suffix (v1.2.3-beta.1). No "v" prefix:
// the git tag carries the prefix, package.json never does.
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/

function readEntry(file) {
  const path = resolve(root, file)
  const raw = readFileSync(path, 'utf8')
  return {
    file,
    path,
    // The repo stores LF; a Windows checkout may hand us CRLF. Keep whatever
    // the working copy already uses so the diff stays empty apart from versions.
    eol: raw.includes('\r\n') ? '\r\n' : '\n',
    json: JSON.parse(raw),
  }
}

function bump(next) {
  const entries = FILES.map(readEntry)
  const before = entries.map((entry) => ({
    file: entry.file,
    version: entry.json.version,
  }))
  const current = before[0].version

  if (!before.every((item) => item.version === current)) {
    console.warn(
      '⚠  Versions were already out of sync — realigning all of them:'
    )
    before.forEach((item) => console.warn(`   ${item.file}: ${item.version}`))
  }

  for (const entry of entries) {
    entry.json.version = next

    // lockfileVersion 3 repeats the root version under packages[""]; npm keeps
    // those two in sync, so a hand-bumped lockfile must too.
    const rootPackage = entry.json.packages?.['']
    if (rootPackage && typeof rootPackage.version === 'string') {
      rootPackage.version = next
    }

    const text =
      JSON.stringify(entry.json, null, 2).split('\n').join(entry.eol) +
      entry.eol
    writeFileSync(entry.path, text, 'utf8')
    console.log(
      `  ✓ ${entry.file}: ${before.find((i) => i.file === entry.file).version} → ${next}`
    )
  }

  return current
}

const [next, ...extra] = process.argv.slice(2)

if (extra.length > 0 || !next || !SEMVER.test(next)) {
  console.error('Usage: npm run release:bump -- <x.y.z>')
  process.exit(1)
}

const previous = bump(next)

console.log(`\nBumped ${previous} → ${next}. Next steps:`)
console.log(
  `  git add package.json package-lock.json extension/package.json extension/package-lock.json`
)
console.log(`  git commit -m "${previous} -> ${next}"`)
console.log('  git push origin master')
console.log(`  git tag v${next}`)
console.log(`  git push origin v${next}`)
console.log(
  '\nTag the commit that CONTAINS this bump. The release workflow checks out the\n' +
    'tagged revision and fails when its version differs from the tag.'
)

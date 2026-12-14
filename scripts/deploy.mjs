// Builds for GitHub Pages (served from /unread/) and force-pushes dist/ to the gh-pages branch.
import { execSync } from 'node:child_process'
import { copyFileSync, writeFileSync, rmSync } from 'node:fs'

const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts })
const remote = execSync('git remote get-url origin').toString().trim()
const repo = remote.replace(/\.git$/, '').split('/').pop()

run('npm run build', { env: { ...process.env, BASE: `/${repo}/` } })
copyFileSync('dist/index.html', 'dist/404.html') // Pages has no SPA fallback
writeFileSync('dist/.nojekyll', '')

rmSync('dist/.git', { recursive: true, force: true })
const git = (c) => run(`git ${c}`, { cwd: 'dist' })
git('init -q -b gh-pages')
git('add -A')
git('-c user.name=deploy -c user.email=deploy@localhost commit -q -m "Deploy"')
git(`push -q -f ${remote} gh-pages`)
rmSync('dist/.git', { recursive: true, force: true })
console.log(`\nDeployed: https://${remote.split('/').at(-2).toLowerCase()}.github.io/${repo}/`)

// Chạy: npm run deploy
// Kiểm tra nội dung, build, rồi đẩy thư mục dist/ lên nhánh gh-pages của repo (GitHub Pages).
// Nhánh gh-pages chỉ chứa bản build và được ghi đè mỗi lần deploy.
import { execSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';

const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts });
const read = (cmd) => execSync(cmd, { encoding: 'utf8' }).trim();

const remote = read('git remote get-url origin');
const m = remote.match(/github\.com[:/]([^/]+)\/(.+?)(\.git)?$/);
if (!m) {
  console.error(`Remote "origin" không phải repo GitHub: ${remote}`);
  process.exit(1);
}
const [, owner, repo] = m;
const siteUrl = `https://${owner.toLowerCase()}.github.io/${repo}/`;
const sha = read('git rev-parse --short HEAD');
const dirty = read('git status --porcelain') !== '';
if (dirty) console.warn('⚠ Có thay đổi chưa commit, bản deploy sẽ gồm cả các thay đổi này.\n');

run('npm run check');
run('npx vite build', { env: { ...process.env, SITE_URL: siteUrl } });

// Đẩy dist/ thành một commit duy nhất trên gh-pages.
writeFileSync('dist/.nojekyll', ''); // GitHub Pages phục vụ nguyên file, không chạy Jekyll
rmSync('dist/.git', { recursive: true, force: true });
const name = read('git config user.name');
const email = read('git config user.email');
const inDist = { cwd: 'dist' };
run('git init -q -b gh-pages', inDist);
run(`git -c user.name="${name}" -c user.email="${email}" add -A`, inDist);
run(`git -c user.name="${name}" -c user.email="${email}" commit -q -m "Deploy ${sha}"`, inDist);
run(`git push -q -f ${remote} gh-pages`, inDist);
rmSync('dist/.git', { recursive: true, force: true });

console.log(`\nĐã deploy ${sha}${dirty ? ' (+ thay đổi chưa commit)' : ''} → ${siteUrl}`);
console.log('GitHub Pages cần khoảng 1 phút để cập nhật.');

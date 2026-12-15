import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

test('local edition excludes hosted endpoints and private files', () => {
  const files = execFileSync('git', ['ls-files', '-z'], {encoding:'utf8'}).split('\0');
  for (const file of files) {
    assert.doesNotMatch(file, /^(?:app\/api\/(?:billing|cron|stripe|landing|telegram|email|analytics|support|qa|desktop\/transfer)\/|app\/\[locale\]\/(?:admin|checkout|precios|blog|demo)\/|components\/(?:admin|landing)\/|lib\/(?:email|analytics|telegram|ops)\/|\.env|vercel\.json)/);
    if (/^(app|components|lib)\//.test(file)) {
      assert.doesNotMatch(readFileSync(file,'utf8'), /(?:STRIPE_SECRET_KEY|RESEND_API_KEY|OPENCODE_GO_API_KEY|TELEGRAM_BOT_TOKEN|CRON_SECRET|api\.stripe\.com|api\.resend\.com)/);
    }
  }
});

test('legacy migration exceptions are specific SHA-256 digests', () => {
  const {previous,retired} = JSON.parse(readFileSync('installer/legacy.json','utf8'));
  for (const digest of [...Object.keys(previous),...Object.values(previous),...retired]) {
    assert.match(digest,/^[a-f0-9]{64}$/);
  }
  assert.equal(new Set(retired).size,retired.length);
});

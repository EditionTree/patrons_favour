// This repository is public. These catch private things before they are published.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), git = (...a) => spawnSync('git', ['-C', ROOT, ...a], { encoding: 'utf8', maxBuffer: 2 ** 28 }), files = git('ls-files', '-z').stdout?.split('\0').filter((f) => f && fs.existsSync(path.join(ROOT, f))) ?? [], skip = { skip: !files.length && 'needs the Git repository' };

const PRIVATE = { 'a link to an AI session': /claude\.ai\/(code|chat|share)\/\w|chatgpt\.com\/(c|share)\/\w/i, 'a private key': /-----BEGIN [A-Z ]*PRIVATE KEY/, 'a password or key for a service': /\b(gh[pousr]_\w{30}|github_pat_\w{20}|sk-[\w-]{24}|AKIA[A-Z0-9]{16}|xox[abp]-\w{10})/, 'a folder from someone\'s computer': /\b[A-Z]:\\{1,2}Users\\{1,2}(?!Public|you|name|\W)\w+|\/(home|Users)\/(?!you\b|name\b)[a-z][\w-]*\//, 'an email address': /[\w.+-]+@(?!example\.|users\.noreply|\d)[\w-]+\.(com|co|org|net|io|uk|me|edu|gov)\b/i };
const ALLOWED = [/noreply@/, /licen[cs]e|OFL/i];

test('privacy: nothing private is in the files or the latest commit', skip, () => {
  const found = []; for (const f of files) { if (f === 'tests/privacy.test.mjs') continue; const t = fs.readFileSync(path.join(ROOT, f), /\.(png|jpe?g|webp|ico|bmp|ogg|mp3|wav|mp4|woff2|onnx)$/i.test(f) ? 'latin1' : 'utf8'); for (const [what, re] of Object.entries(PRIVATE)) { if (what === 'an email address' && (/\.(png|jpe?g|webp|ico|bmp|ogg|mp3|wav|mp4|woff2|onnx)$/i.test(f) || ALLOWED[1].test(f))) continue; const m = re.exec(t); if (m && !ALLOWED[0].test(m[0])) found.push(`${f}: ${what} (${m[0].slice(0, 60)})`); } }
  const said = git('log', '-1', '--format=%B%n%an %ae').stdout; for (const [what, re] of Object.entries(PRIVATE)) { const m = re.exec(said); if (m && !/noreply/.test(m[0])) found.push(`the latest commit: ${what}`); } assert.deepEqual(found, []);
});
test('privacy: only the example vault and its trailers are here', skip, () => {
  const example = /^examples\/(drowned-bell-cinematic|the-drowned-bell)\//; assert.deepEqual(files.filter((f) => !example.test(f) && /(^|\/)(gm-report\.md|withheld\.json|player-view\.json|player-safe-source\.\w+|trailer\.mp4|ai\.json|studio\.json|key4\.db|\.env)$/.test(f) || /^undefined\//.test(f)), []);
});

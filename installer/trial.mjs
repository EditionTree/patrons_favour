// Installs the real program on Windows, uses it the way a person would, then removes it. Run by GitHub, or: node installer/trial.mjs
import { spawn, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const { env } = process, root = path.resolve(import.meta.dirname, '..'), shots = path.join(root, 'build/trial'), home = path.join(env.LOCALAPPDATA, 'Programs/DM Companion'), exe = path.join(home, 'DM Companion.exe'), data = path.join(env.LOCALAPPDATA, 'DM Companion'), note = path.join(data, 'open.json');
fs.mkdirSync(shots, { recursive: true }); const t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, f, ms = 60000) { for (const end = Date.now() + ms; Date.now() < end; await wait(250)) { const v = await f(); if (v) return v; } throw new Error(`Gave up waiting: ${what}`); }
const ps = (c) => spawnSync('powershell', ['-NoProfile', '-Command', c], { encoding: 'utf8' }).stdout.trim();
// Everything it needs must be inside it, so it gets a PATH with only Windows on it.
const bare = { ...env, DM_WINDOW_ARGS: '--remote-debugging-port=9333' }; for (const k of Object.keys(bare)) if (/^(path|node_.*|trailer_.*)$/i.test(k)) delete bare[k]; bare.Path = `${env.SystemRoot}\\System32;${env.SystemRoot}`;
const start = () => { const p = spawn(exe, { env: bare, stdio: 'ignore' }); p.over = new Promise((r) => p.on('exit', r)); return p; };

const setup = spawnSync(path.join(root, 'build/DM-Companion-Setup.exe'), ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/TASKS=desktopicon', `/LOG=${path.join(shots, 'setup.log')}`]); assert.equal(setup.status, 0, 'the installer failed'); assert.ok(fs.existsSync(exe)); log('installed');
for (const [n, d] of [['Start menu', ps('[Environment]::GetFolderPath("Programs")')], ['desktop', ps('[Environment]::GetFolderPath("Desktop")')]]) assert.ok(fs.existsSync(path.join(d, 'DM Companion.lnk')), `no ${n} icon`);
let video, page, cdp;
/** A picture for the results, and a small copy in the log, where it can be seen without a download. */
const shot = async (name) => { await page.screenshot({ path: path.join(shots, `${name}.png`) }); console.log(`::group::PICTURE ${name}\n${(await page.screenshot({ type: 'jpeg', quality: 55 })).toString('base64')}\n::endgroup::`); };
try {
  const program = start(), { pid } = await until('it to start', () => { try { return JSON.parse(fs.readFileSync(note)); } catch { return null; } }); log('started');
  cdp = await until('its window', async () => { try { return await chromium.connectOverCDP('http://127.0.0.1:9333'); } catch { return null; } }); page = await until('its page', () => cdp.contexts().flatMap((c) => c.pages()).find((p) => p.url().startsWith('http://127.0.0.1'))); page.setDefaultTimeout(20000); const faults = []; page.on('pageerror', (e) => faults.push(e.message));
  await page.waitForSelector('.tool'); log('window open', JSON.stringify(await page.evaluate(() => [innerWidth, innerHeight, navigator.userAgent.match(/Edg|Chrome/g)?.at(-1)]))); await shot('1-start');
  const again = start(); assert.equal(await Promise.race([again.over, wait(20000)]), 0, 'opening it twice should hand over to the first'); assert.equal(JSON.parse(fs.readFileSync(note)).pid, pid); log('opened twice, still one program');

  await page.click('button:text-is("Set up a vault")'); const parent = await page.locator('label:has-text("Where to keep it") input').inputValue(); log('documents:', parent); assert.equal(parent.toLowerCase(), ps('[Environment]::GetFolderPath("MyDocuments")').toLowerCase());
  await page.locator('label:has-text("Campaign name") input').first().fill('Tëst: Ash & Embers?'); await page.click('text=Create the vault'); await page.waitForSelector('text=is ready'); assert.ok(fs.existsSync(path.join(parent, 'Tëst Ash & Embers/Campaign Dashboard.canvas'))); log('vault made');

  await page.click('#home'); await page.click('button:text-is("Make a trailer")'); await page.click('text=Try it with the example vault'); await page.click('.pick:has-text("Campaign")'); await page.selectOption('label:has-text("Length") select', '30'); await page.selectOption('label:has-text("Pace") select', 'fast'); await page.selectOption('label:has-text("Voice") select', 'deep');
  await page.click('text=Write the first draft'); await page.waitForSelector('.card'); await wait(4000); await page.locator('.line textarea').first().fill('It works on Windows.'); await wait(1500); await shot('2-scenes');
  await page.click('text=Set up the voice'); await page.waitForSelector('text=Read the lines', { timeout: 300000 }); log('voice installed'); await page.click('text=Read the lines'); await page.waitForSelector('text=Every line has a voice', { timeout: 120000 }); log('lines read out');
  await page.click('text=Next →'); await page.check('input[type=checkbox]'); await page.click('button.main:has-text("Make the trailer")'); await page.waitForSelector('.job'); await wait(8000);
  log('windows on screen while it works:', ps('(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { $_.ProcessName + ":" + $_.MainWindowTitle }) -join " | "'));
  await page.waitForSelector('video', { timeout: 420000 }); await wait(1000); log('trailer made, seconds:', await page.evaluate(() => document.querySelector('video').duration)); await shot('3-made');
  const videos = path.join(ps('[Environment]::GetFolderPath("MyVideos")'), 'DM Companion'); video = fs.readdirSync(videos, { recursive: true }).map((f) => path.join(videos, f)).find((f) => path.basename(f) === 'trailer.mp4'); assert.ok(video); log('saved in', video); fs.copyFileSync(video, path.join(shots, 'trailer.mp4'));
  await page.click('text=Show in folder'); await wait(1500); await page.click('#steps button:has-text("Shape")'); await page.waitForSelector('.card'); await page.click('#steps button:has-text("Make")'); await page.check('input[type=checkbox]'); await page.click('text=Make it again'); await page.waitForSelector('.job'); await page.waitForSelector('video', { timeout: 120000 }); log('made again over the top');
  assert.deepEqual(faults, []); await page.close(); const t = Date.now(); assert.equal(await Promise.race([program.over, wait(90000)]), 0, 'closing the window should stop the program'); log(`stopped ${((Date.now() - t) / 1000).toFixed(0)}s after its window closed`); assert.ok(!fs.existsSync(note));
} catch (e) { if (page) await shot('failed').catch(() => {}); console.log('Windows:', ps('(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { $_.ProcessName + ":" + $_.MainWindowTitle }) -join " | "')); throw e; } finally { await cdp?.close().catch(() => {}); }
const gone = spawnSync(path.join(home, 'unins000.exe'), ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART']); assert.equal(gone.status, 0); await until('it to be removed', () => !fs.existsSync(exe) && !fs.existsSync(path.join(data, 'narrator'))); assert.ok(fs.existsSync(video), 'removing it must keep your trailers'); log('removed, and the trailer was kept'); process.exit(0);

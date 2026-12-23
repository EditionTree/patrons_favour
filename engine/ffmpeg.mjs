import { spawn, spawnSync } from 'node:child_process';
export const FFMPEG = process.env.TRAILER_FFMPEG || 'ffmpeg';
export function hasFfmpeg() { return spawnSync(FFMPEG, ['-version'], { stdio: 'ignore', windowsHide: true }).status === 0; }
export function ffmpeg(args, input) {
  const r = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args], { input, maxBuffer: 2 ** 31 - 1, windowsHide: true });
  if (r.status !== 0) throw new Error(`FFmpeg failed: ${r.error?.message ?? r.stderr}`); return r.stdout;
}
export const ffmpegPipe = (args) => spawn(FFMPEG, ['-v', 'error', '-y', ...args], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });

const { app, BrowserWindow, ipcMain, dialog, protocol, shell, utilityProcess, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { Readable } = require('stream');
const crypto = require('crypto');

const FFMPEG = require('ffmpeg-static').replace('app.asar', 'app.asar.unpacked');
const APP_DIR = __dirname;
const CACHE_DIR = path.join(app.getPath('userData'), 'cache');
const MODELS_DIR = path.join(app.getPath('userData'), 'models');
fs.mkdirSync(CACHE_DIR, { recursive: true });

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.cjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.bmp': 'image/bmp',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/mp4', '.webm': 'video/webm', '.mkv': 'video/webm', '.avi': 'video/x-msvideo',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.opus': 'audio/ogg',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2',
};

function serveFile(filePath, request) {
  let stat;
  try { stat = fs.statSync(filePath); } catch { return new Response('not found', { status: 404 }); }
  const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
  const range = request.headers.get('range');
  const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache' };
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? parseInt(m[1], 10) : 0;
    let end = m && m[2] ? parseInt(m[2], 10) : stat.size - 1;
    if (m && !m[1] && m[2]) { start = Math.max(0, stat.size - parseInt(m[2], 10)); end = stat.size - 1; }
    end = Math.min(end, stat.size - 1);
    if (start > end || start >= stat.size) {
      return new Response(null, { status: 416, headers: { ...base, 'Content-Range': `bytes */${stat.size}` } });
    }
    const stream = fs.createReadStream(filePath, { start, end });
    return new Response(Readable.toWeb(stream), {
      status: 206,
      headers: { ...base, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': String(end - start + 1) },
    });
  }
  return new Response(Readable.toWeb(fs.createReadStream(filePath)), { status: 200, headers: { ...base, 'Content-Length': String(stat.size) } });
}

function runFFmpeg(args, { collectStdout = false } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, args, { windowsHide: true });
    const out = [];
    let err = '';
    p.stdout.on('data', (d) => { if (collectStdout) out.push(d); });
    p.stderr.on('data', (d) => { err += d.toString(); if (err.length > 200000) err = err.slice(-100000); });
    p.on('error', reject);
    p.on('close', (code) => resolve({ code, stdout: Buffer.concat(out), stderr: err }));
  });
}

// ---------- mídia ----------
async function probe(file) {
  const { stderr } = await runFFmpeg(['-hide_banner', '-i', file]);
  const dm = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr);
  const duration = dm ? (+dm[1]) * 3600 + (+dm[2]) * 60 + parseFloat(dm[3]) : 0;
  const vLine = (stderr.match(/Stream #.*Video:.*/g) || []).find((l) => !/attached pic/.test(l));
  const hasAudio = /Stream #.*Audio:/.test(stderr);
  let width = 0, height = 0;
  if (vLine) { const sm = /, (\d{2,5})x(\d{2,5})/.exec(vLine); if (sm) { width = +sm[1]; height = +sm[2]; } }
  // vídeos de celular gravados "em pé" vêm com metadado de rotação
  const rm = /rotation of (-?\d+(?:\.\d+)?) degrees/.exec(stderr) || /rotate\s*:\s*(-?\d+)/.exec(stderr);
  if (rm && Math.abs(Math.round(parseFloat(rm[1]))) % 180 === 90) [width, height] = [height, width];
  const ext = path.extname(file).toLowerCase();
  const isImage = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg'].includes(ext);
  const type = isImage ? 'image' : vLine ? 'video' : hasAudio ? 'audio' : 'unknown';
  return { path: file, name: path.basename(file), type, duration, hasAudio, width, height };
}

function cacheKey(file, extra) {
  let mtime = 0;
  try { mtime = fs.statSync(file).mtimeMs; } catch {}
  return crypto.createHash('md5').update(file + '|' + mtime + '|' + extra).digest('hex');
}

async function thumbnail(file, duration) {
  const out = path.join(CACHE_DIR, cacheKey(file, 'thumb') + '.jpg');
  if (!fs.existsSync(out)) {
    const ss = Math.min(1, (duration || 0) / 3).toFixed(2);
    await runFFmpeg(['-y', '-ss', ss, '-i', file, '-frames:v', '1', '-vf', 'scale=240:-2', out]);
  }
  return fs.existsSync(out) ? out : null;
}

async function waveform(file) {
  const out = path.join(CACHE_DIR, cacheKey(file, 'wave') + '.png');
  if (!fs.existsSync(out)) {
    await runFFmpeg(['-y', '-i', file, '-filter_complex', 'aformat=channel_layouts=mono,showwavespic=s=2000x80:colors=#ffffff', '-frames:v', '1', out]);
  }
  return fs.existsSync(out) ? out : null;
}

// ---------- legendas ----------
let transcriber = null;
const pending = new Map();
let progressTarget = null;
function getTranscriber() {
  if (transcriber) return transcriber;
  transcriber = utilityProcess.fork(path.join(APP_DIR, 'transcriber.js'), [], { serviceName: 'Transcritor', stdio: 'pipe' });
  transcriber.stderr && transcriber.stderr.on('data', (d) => console.error('[transcriber]', d.toString()));
  transcriber.on('message', (m) => {
    if (m.type === 'progress') { progressTarget && !progressTarget.isDestroyed() && progressTarget.send('caption-progress', m); return; }
    const p = pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    m.type === 'done' ? p.resolve(m.segments) : p.reject(new Error(m.error));
  });
  transcriber.on('exit', () => {
    transcriber = null;
    for (const p of pending.values()) p.reject(new Error('O processo de transcrição foi encerrado.'));
    pending.clear();
  });
  return transcriber;
}

// ---------- exportação ----------
let exportProc = null;
let exportErr = '';
let exportPath = '';

function atempoChain(speed) {
  const parts = [];
  let s = speed;
  while (s < 0.5) { parts.push('atempo=0.5'); s /= 0.5; }
  while (s > 100) { parts.push('atempo=100'); s /= 100; }
  if (Math.abs(s - 1) > 1e-4) parts.push(`atempo=${s.toFixed(5)}`);
  return parts;
}

// Formatos de saída suportados
const FORMATS = {
  mp4: { video: true, audio: true },
  hevc: { video: true, audio: true },
  webm: { video: true, audio: true },
  prores: { video: true, audio: true },
  gif: { video: true, audio: false },
  mp3: { video: false, audio: true },
  wav: { video: false, audio: true },
};

function startExport(opts) {
  const { outPath, fps, width, height, inW, inH, duration, audio, quality } = opts;
  const format = FORMATS[opts.format] ? opts.format : 'mp4';
  const F = FORMATS[format];
  exportPath = outPath;
  exportErr = '';
  const args = ['-y', '-hide_banner'];
  if (F.video) args.push('-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${inW}x${inH}`, '-framerate', String(fps), '-i', 'pipe:0');
  else args.push('-nostdin');
  const base = F.video ? 1 : 0;
  const filters = [];
  const labels = [];
  audio.forEach((a, i) => {
    args.push('-i', a.path);
    const idx = i + base;
    const chain = [
      `atrim=start=${a.in.toFixed(4)}:end=${(a.in + a.len * a.speed).toFixed(4)}`,
      'asetpts=PTS-STARTPTS',
      ...atempoChain(a.speed),
      `volume=${a.volume.toFixed(3)}`,
    ];
    if (a.fadeIn > 0) chain.push(`afade=t=in:st=0:d=${a.fadeIn.toFixed(3)}`);
    if (a.fadeOut > 0) chain.push(`afade=t=out:st=${Math.max(0, a.len - a.fadeOut).toFixed(3)}:d=${a.fadeOut.toFixed(3)}`);
    chain.push('aresample=48000', 'aformat=channel_layouts=stereo', `adelay=delays=${Math.round(a.start * 1000)}:all=1`);
    filters.push(`[${idx}:a]${chain.join(',')}[a${i}]`);
    labels.push(`[a${i}]`);
  });
  if (F.audio) {
    if (labels.length) {
      filters.push(`${labels.join('')}amix=inputs=${labels.length}:normalize=0:dropout_transition=0,apad[aout]`);
    } else {
      args.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo');
      filters.push(`[${base}:a]anull[aout]`);
    }
  }
  // Encaixa o quadro na resolução de saída (com tarjas se a proporção for diferente)
  const fit = `scale=${width}:${height}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`;
  const q = quality === 'alta' ? 0 : quality === 'leve' ? 2 : 1;
  if (F.audio) args.push('-filter_complex', filters.join(';'));
  if (F.video) args.push('-map', '0:v');
  if (F.audio) args.push('-map', '[aout]');
  switch (format) {
    case 'mp4':
      args.push('-vf', `${fit},format=yuv420p`, '-c:v', 'libx264', '-preset', 'medium', '-crf', ['17', '21', '26'][q], '-r', String(fps),
        '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart');
      break;
    case 'hevc':
      args.push('-vf', `${fit},format=yuv420p`, '-c:v', 'libx265', '-preset', 'medium', '-crf', ['20', '24', '29'][q], '-tag:v', 'hvc1', '-r', String(fps),
        '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart');
      break;
    case 'webm':
      args.push('-vf', `${fit},format=yuv420p`, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', ['24', '31', '38'][q], '-row-mt', '1', '-deadline', 'good', '-cpu-used', '3', '-r', String(fps),
        '-c:a', 'libopus', '-b:a', '160k');
      break;
    case 'prores':
      args.push('-vf', `${fit},format=yuv422p10le`, '-c:v', 'prores_ks', '-profile:v', ['3', '2', '1'][q], '-r', String(fps), '-c:a', 'pcm_s16le');
      break;
    case 'gif': {
      const gfps = Math.min(fps, 15);
      args.push('-vf', `fps=${gfps},${fit},split[g0][g1];[g0]palettegen=stats_mode=diff[gp];[g1][gp]paletteuse=dither=bayer:bayer_scale=4`, '-loop', '0');
      break;
    }
    case 'mp3':
      args.push('-c:a', 'libmp3lame', '-b:a', ['320k', '192k', '128k'][q]);
      break;
    case 'wav':
      args.push('-c:a', 'pcm_s16le');
      break;
  }
  args.push('-t', duration.toFixed(3), outPath);
  exportProc = spawn(FFMPEG, args, { windowsHide: true });
  exportProc.stderr.on('data', (d) => { exportErr += d.toString(); if (exportErr.length > 100000) exportErr = exportErr.slice(-50000); });
  exportProc.stdin.on('error', () => {});
  exportProc.on('error', (e) => { exportErr += String(e); });
}

function writeFrame(buf) {
  return new Promise((resolve, reject) => {
    if (!exportProc || exportProc.exitCode !== null) return reject(new Error('FFmpeg parou:\n' + exportErr.slice(-1500)));
    const ok = exportProc.stdin.write(Buffer.from(buf));
    if (ok) resolve(); else exportProc.stdin.once('drain', resolve);
  });
}

function finishExport(cancel) {
  return new Promise((resolve) => {
    const p = exportProc;
    exportProc = null;
    if (!p) return resolve({ ok: false, error: 'Nenhuma exportação ativa' });
    if (cancel) { p.kill(); try { fs.unlinkSync(exportPath); } catch {} return resolve({ ok: false, cancelled: true }); }
    p.on('close', (code) => resolve(code === 0 ? { ok: true, path: exportPath } : { ok: false, error: exportErr.slice(-1500) }));
    p.stdin.end();
  });
}

// ---------- janela ----------
function createWindow() {
  const win = new BrowserWindow({
    width: 1500, height: 920, minWidth: 1100, minHeight: 700,
    backgroundColor: '#0d0e10', title: 'Kineo',
    icon: path.join(APP_DIR, 'build', 'icon.png'),
    webPreferences: { preload: path.join(APP_DIR, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false },
  });
  Menu.setApplicationMenu(null);
  win.loadURL('app://local/src/index.html');
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
  });
  let allowClose = false;
  win.on('close', (e) => {
    if (allowClose) return;
    e.preventDefault();
    win.webContents.send('request-close');
  });
  ipcMain.removeHandler('confirm-close');
  ipcMain.handle('confirm-close', () => { allowClose = true; win.close(); });
}

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    const p = decodeURIComponent(url.pathname);
    if (p.startsWith('/__media__/')) return serveFile(p.slice('/__media__/'.length), request);
    const local = path.normalize(path.join(APP_DIR, p));
    if (!local.startsWith(APP_DIR)) return new Response('forbidden', { status: 403 });
    return serveFile(local, request);
  });

  ipcMain.handle('open-media', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      title: 'Importar mídia', properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Mídia', extensions: ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi', 'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] },
        { name: 'Todos os arquivos', extensions: ['*'] },
      ],
    });
    return r.canceled ? [] : r.filePaths;
  });
  ipcMain.handle('probe', async (e, file) => {
    const info = await probe(file);
    if (info.type === 'video') info.thumb = await thumbnail(file, info.duration);
    if (info.type === 'image') info.thumb = file;
    if (info.hasAudio) info.wave = await waveform(file);
    return info;
  });
  // Decodifica o trecho usado de um clipe de vídeo em JPEGs, já no fps/velocidade da exportação.
  ipcMain.handle('extract-frames', async (e, { file, start, len, speed, fps, maxW, maxH }) => {
    const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'kineo-'));
    const vf = `setpts=(PTS-STARTPTS)/${speed.toFixed(6)},fps=${fps},` +
      `scale=w=${maxW}:h=${maxH}:force_original_aspect_ratio=decrease:flags=bicubic`;
    const { code, stderr } = await runFFmpeg(['-hide_banner', '-ss', start.toFixed(4), '-t', (len * speed + 0.5).toFixed(4),
      '-i', file, '-an', '-vf', vf, '-q:v', '2', path.join(dir, 'f%06d.jpg')]);
    const count = fs.readdirSync(dir).length;
    if (code !== 0 && !count) throw new Error(stderr.slice(-800));
    return { dir, count };
  });
  ipcMain.handle('remove-dir', (e, dir) => {
    if (dir && path.basename(dir).startsWith('kineo-')) fs.rmSync(dir, { recursive: true, force: true });
  });
  ipcMain.handle('transcribe', (e, { file, start, end, model, language }) => {
    progressTarget = e.sender;
    return (async () => {
      const { stdout, code, stderr } = await runFFmpeg(['-hide_banner', '-ss', String(start), '-to', String(end), '-i', file,
        '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', 'pipe:1'], { collectStdout: true });
      if (code !== 0) throw new Error('Falha ao extrair áudio: ' + stderr.slice(-500));
      const samples = new Float32Array(stdout.buffer, stdout.byteOffset, Math.floor(stdout.length / 4)).slice();
      const id = crypto.randomUUID();
      const t = getTranscriber();
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        t.postMessage({ type: 'transcribe', id, samples, model, language, cacheDir: MODELS_DIR });
      });
    })();
  });
  ipcMain.handle('save-dialog', async (e, { title, defaultName, filters }) => {
    const r = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), {
      title, defaultPath: path.join(app.getPath('videos'), defaultName), filters,
    });
    return r.canceled ? null : r.filePath;
  });
  ipcMain.handle('open-project-dialog', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      title: 'Abrir projeto', properties: ['openFile'], filters: [{ name: 'Projeto Kineo', extensions: ['kineo', 'cfproj'] }],
    });
    if (r.canceled) return null;
    return { path: r.filePaths[0], data: fs.readFileSync(r.filePaths[0], 'utf8') };
  });
  ipcMain.handle('write-file', (e, { file, data }) => { fs.writeFileSync(file, data, 'utf8'); return true; });
  ipcMain.handle('export-start', (e, opts) => { startExport(opts); return true; });
  ipcMain.handle('write-binary', (e, { file, data }) => { fs.writeFileSync(file, Buffer.from(data)); return true; });
  // Salva um quadro (PNG) no cache e devolve o caminho, para "congelar quadro"
  ipcMain.handle('save-cache-png', (e, data) => {
    const file = path.join(CACHE_DIR, 'freeze-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.png');
    fs.writeFileSync(file, Buffer.from(data));
    return file;
  });
  // Grava um arquivo gerado pelo app (ex.: efeito sonoro) no cache, com nome fixo
  ipcMain.handle('save-cache-file', (e, { name, data }) => {
    const file = path.join(CACHE_DIR, String(name).replace(/[^\w.-]/g, '_'));
    fs.writeFileSync(file, Buffer.from(data));
    return file;
  });
  // Salvamento automático para recuperar o projeto se o app fechar de repente
  const AUTOSAVE = path.join(app.getPath('userData'), 'autosave.kineo');
  ipcMain.handle('autosave-write', (e, data) => { fs.writeFileSync(AUTOSAVE, data, 'utf8'); return true; });
  ipcMain.handle('autosave-read', () => {
    try { return { data: fs.readFileSync(AUTOSAVE, 'utf8'), time: fs.statSync(AUTOSAVE).mtimeMs }; } catch { return null; }
  });
  ipcMain.handle('autosave-clear', () => { try { fs.unlinkSync(AUTOSAVE); } catch {} return true; });
  ipcMain.handle('open-external', (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });
  ipcMain.handle('export-frame', (e, buf) => writeFrame(buf));
  ipcMain.handle('export-finish', (e, cancel) => finishExport(cancel));
  ipcMain.handle('show-in-folder', (e, file) => shell.showItemInFolder(file));
  ipcMain.handle('file-exists', (e, file) => fs.existsSync(file));

  createWindow();
});

app.on('window-all-closed', () => {
  if (transcriber) transcriber.kill();
  app.quit();
});

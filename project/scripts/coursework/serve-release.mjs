import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Local production preview; uses only Node built-ins and never writes the application directory.
const root = path.resolve(process.argv[2] ?? fileURLToPath(new URL('./logic-workshop/', import.meta.url)));
const port = Number(process.argv[3] ?? 5188);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('端口须为1024至65535。');
await stat(path.join(root, 'index.html'));
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const server = http.createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
  let route;
  try { route = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400); res.end(); return; }
  if (route === '/' || route === '/logic-workshop') { res.writeHead(302, { Location: '/logic-workshop/' }); res.end(); return; }
  if (!route.startsWith('/logic-workshop/')) { res.writeHead(404); res.end(); return; }
  const relative = route.slice('/logic-workshop/'.length) || 'index.html';
  const target = path.resolve(root, relative);
  if (!target.startsWith(root + path.sep)) { res.writeHead(404); res.end(); return; }
  try {
    const bytes = await readFile(target);
    res.writeHead(200, { 'Content-Type': mime[path.extname(target)] ?? 'application/octet-stream', 'Content-Length': bytes.length, 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  } catch { res.writeHead(404); res.end(); }
});
server.on('error', error => { console.error(`无法启动：${error.message}`); process.exitCode = 1; });
server.listen(port, '127.0.0.1', async () => {
  const lab = process.argv[4] === '--neuron-lab';
  const chapter = process.argv[4] === '--chapter-eight';
  const demo = process.argv[4] === '--handwriting-demo';
  const route = demo ? '?chapter=8&demo=1' : chapter ? '?chapter=8' : lab ? '?lab=neuron' : '';
  const url = `http://127.0.0.1:${port}/logic-workshop/${route}`;
  console.log(`逻辑工坊已启动，浏览器地址为 ${url}\n请保持本窗口打开，按 Ctrl+C 停止。`);
  if ((lab || chapter || demo || process.argv[4] === '--workshop') && process.platform === 'darwin' && !process.env.CSB_NO_OPEN) {
    const { execFile } = await import('node:child_process');
    execFile('/usr/bin/open', [url], err => { if (err) console.log('请将上面的地址复制到浏览器中打开。'); });
  }
});

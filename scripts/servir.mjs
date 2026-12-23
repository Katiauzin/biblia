/** Serve a pasta out como a Vercel: endereços sem .html. Uso: npm run servir [porta] */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { tsImport } from 'tsx/esm/api'

const pasta = process.env.PASTA ?? 'out'
const porta = Number(process.argv[2] ?? process.env.PORT ?? 4173)
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.m4a': 'audio/mp4',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
}

/** Nos testes, imita uma versão nova do app: muda o sw.js sem montar tudo de novo. */
const selo = process.env.SELO
/** Imita as telas de outra publicação: o Next vê que não são da mesma e recarrega a página inteira. */
const outra = process.env.OUTRA
/** Imita a internet que cai depois de tantos livros da Bíblia. */
let livros = Number(process.env.LIVROS || Infinity)

/** A mesma sala online da Vercel, com as salas guardadas na memória. */
let salas
async function api(req, res) {
  try {
    salas ??= tsImport('../src/servidor/salas.ts', import.meta.url)
    const partes = []
    for await (const p of req) partes.push(p)
    const { [req.method]: atender } = await salas
    if (!atender) return res.writeHead(405).end()
    const r = await atender(new Request(new URL(req.url, 'http://localhost'), { method: req.method, headers: req.headers, ...(partes.length && { body: Buffer.concat(partes) }) }))
    res.writeHead(r.status, Object.fromEntries(r.headers)).end(await r.text())
  } catch (e) {
    console.error(e)
    res.writeHead(500).end()
  }
}

createServer((req, res) => {
  if (req.url.split('?')[0] === '/api/sala') return void api(req, res)
  const caminho = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
  if (caminho.endsWith('.html')) return res.writeHead(308, { Location: caminho.replace(/(index)?\.html$/, '') || '/' }).end()
  if (/^\/biblia\/.+\.json$/.test(caminho) && --livros < 0) return void req.socket.destroy()
  const base = join(pasta, caminho)
  const eArquivo = (p) => existsSync(p) && statSync(p).isFile()
  let arquivo = [base, `${base}.html`, join(base, 'index.html')].find((p) => eArquivo(p) && p !== join(pasta, '404.html'))
  const achou = Boolean(arquivo)
  arquivo ??= join(pasta, '404.html')
  res.writeHead(achou ? 200 : 404, {
    'Content-Type': TIPOS[extname(arquivo)] ?? 'application/octet-stream',
    'Cache-Control': 'public, max-age=0, must-revalidate',
  })
  if (selo && caminho === '/sw.js') return res.end(`${readFileSync(arquivo)}\n// ${selo}`)
  if (outra && arquivo.endsWith('.txt')) return res.end(readFileSync(arquivo, 'utf8').replace(/"b":"[^"]*"/, '"b":"outra"'))
  createReadStream(arquivo).pipe(res)
}).listen(porta, () => console.log(`http://localhost:${porta}`))

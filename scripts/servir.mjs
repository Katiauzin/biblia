/** Serve a pasta out como a Vercel: endereços sem .html. Uso: npm run servir [porta] */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'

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
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
}

/** Nos testes, imita uma versão nova do app: muda o sw.js sem montar tudo de novo. */
const selo = process.env.SELO
/** Imita as telas de outra publicação: o Next vê que não são da mesma e recarrega a página inteira. */
const outra = process.env.OUTRA

createServer((req, res) => {
  const caminho = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
  if (caminho.endsWith('.html')) return res.writeHead(308, { Location: caminho.replace(/(index)?\.html$/, '') || '/' }).end()
  const base = join(pasta, caminho)
  const eArquivo = (p) => existsSync(p) && statSync(p).isFile()
  let arquivo = [base, `${base}.html`, join(base, 'index.html')].find((p) => eArquivo(p) && p !== join(pasta, '404.html'))
  const achou = Boolean(arquivo)
  arquivo ??= join(pasta, '404.html')
  res.writeHead(achou ? 200 : 404, {
    'Content-Type': TIPOS[extname(arquivo)] ?? 'application/octet-stream',
    'Cache-Control': caminho.startsWith('/_next/static') || caminho.startsWith('/biblia/blivre') ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  if (selo && caminho === '/sw.js') return res.end(`${readFileSync(arquivo)}\n// ${selo}`)
  if (outra && arquivo.endsWith('.txt')) return res.end(readFileSync(arquivo, 'utf8').replace(/"b":"[^"]*"/, '"b":"outra"'))
  createReadStream(arquivo).pipe(res)
}).listen(porta, () => console.log(`http://localhost:${porta}`))

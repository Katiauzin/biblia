/**
 * Transforma o USFM original em um JSON por livro.
 * Uso: npm run biblia
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strFromU8, unzipSync } from 'fflate'
import { LIVROS } from '../src/nucleo/livros'
import { textoDasPartes } from '../src/nucleo/texto'
import type { CorrecaoPublicada, FichaLivro, Livro, Parte, Traducao } from '../src/nucleo/tipos'
import { lerUsfm, partes } from './usfm'

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const ARQUIVO = 'porbr2018_usfm.zip'
export const SHA256 = '806c23cea78938186e131c3b6b42e94fedc7c75c86f211dfcff4f5f58ff4f1c4'

export interface Correcao {
  ref: string
  tipo: CorrecaoPublicada['tipo']
  ate?: number
  /** Texto exato que está no original. Se a fonte mudar, a importação para. */
  de: string
  para: string
  motivo: string
}

/** Cartas em que o último versículo traz junto uma observação sobre a própria carta: de onde foi escrita, quem a levou. */
const COM_OBSERVACAO = new Set(
  ['ROM.16.27', '1CO.16.24', '2CO.13.14', 'GAL.6.18', 'EPH.6.24', 'PHP.4.23', 'COL.4.18', '1TH.5.28', '2TH.3.18', '1TI.6.21', '2TI.4.22', 'TIT.3.15', 'PHM.1.25', 'HEB.13.25'],
)
/** Vem em itálico, menos em Colossenses, onde está entre parênteses. Depois dela só pode haver uma nota. */
const OBSERVACAO = /(?:\\add ([^\\]+)\\add\*|(\([^()]+\)))(?=(?: \\f [^*]+\\f\*)?$)/

function separarObservacao(ref: string, texto: string): string {
  if (!OBSERVACAO.test(texto)) throw new Error(`${ref}: não achei a observação do fim da carta.`)
  return texto.replace(OBSERVACAO, (_, italico, parenteses) => `\\obs ${italico ?? parenteses} \\obs*`)
}

export const sha = (dados: string | Uint8Array) => createHash('sha256').update(dados).digest('hex')

export function lerCorrecoes(): Correcao[] {
  return JSON.parse(readFileSync(join(RAIZ, 'conteudo/correcoes-blivre.json'), 'utf8'))
}

/** Erro de digitação do original: `de` é um pedaço do texto como o app o mostrava, e aparece uma vez só no versículo. */
export interface Digitacao {
  ref: string
  de: string
  para: string
}

export function lerDigitacao(): Digitacao[] {
  return JSON.parse(readFileSync(join(RAIZ, 'conteudo/digitacao-blivre.json'), 'utf8'))
}

const vezes = (s: string, pedaco: string) => s.split(pedaco).length - 1

/** Troca o pedaço dentro do texto ou da palavra acrescentada. Nota e citação ficam como estão. */
function consertar(p: Parte[], { ref, de, para }: Digitacao): Parte[] {
  const texto = (x: Parte) => (typeof x === 'string' ? x : 'a' in x ? x.a : '')
  if (!de || de === para || p.reduce((n, x) => n + vezes(texto(x), de), 0) !== 1) throw new Error(`${ref}: “${de}” não aparece uma vez só no texto.`)
  return p.map((x) => (!texto(x).includes(de) ? x : typeof x === 'string' ? x.replace(de, () => para) : { a: texto(x).replace(de, () => para) }))
}

/** Os livros de um arquivo do eBible.org, pelo código. Só lê: nada do arquivo é executado. */
export function abrirZip(pasta: string, arquivo: string, sha256: string): Map<string, string> {
  const zip = readFileSync(join(RAIZ, 'conteudo/fontes', pasta, arquivo))
  if (sha(zip) !== sha256) throw new Error(`${arquivo}: o original mudou, com SHA-256 diferente do registrado.`)
  const livros = new Map<string, string>()
  for (const [nome, bytes] of Object.entries(unzipSync(zip))) {
    const m = /^\d+-([A-Z0-9]{3})(\w+)\.usfm$/.exec(nome)
    if (m && arquivo.startsWith(m[2])) livros.set(m[1], strFromU8(bytes))
  }
  return livros
}
export const abrirFonte = () => abrirZip('blivre', ARQUIVO, SHA256)

export interface Importacao {
  livros: Livro[]
  arquivos: Map<string, string>
  ficha: Traducao
}

export function importar(fonte = abrirFonte(), correcoes = lerCorrecoes(), digitacao = lerDigitacao()): Importacao {
  const porRef = new Map(correcoes.map((c) => [c.ref, c]))
  const usadas = new Set<string>()
  const livros: Livro[] = LIVROS.map(({ id }) => {
    const bruto = fonte.get(id)
    if (!bruto) throw new Error(`Falta o livro ${id} no original.`)
    const { capitulos, id: lido } = lerUsfm(bruto, (ref, texto) => {
      const c = porRef.get(ref)
      if (!c) return { bruto: COM_OBSERVACAO.has(ref) ? separarObservacao(ref, texto) : texto }
      if (c.de !== texto) throw new Error(`${ref}: o original não bate com a correção registrada.`)
      usadas.add(ref)
      const aviso = c.tipo === 'revisao' || c.tipo === 'cortado' ? c.tipo : undefined
      return { bruto: c.para, ate: c.ate, aviso }
    })
    if (lido !== id) throw new Error(`Esperava ${id} e veio ${lido}.`)
    return { id, capitulos }
  })
  const sobra = correcoes.filter((c) => !usadas.has(c.ref))
  if (sobra.length) throw new Error(`Correções sem versículo: ${sobra.map((c) => c.ref).join(', ')}`)

  for (const d of digitacao) {
    const [l, c, v] = d.ref.split('.')
    const verso = livros.find((x) => x.id === l)?.capitulos[Number(c) - 1]?.versos.find((x) => x.v === Number(v))
    if (!verso) throw new Error(`${d.ref}: conserto de digitação sem versículo.`)
    verso.p = consertar(verso.p, d)
  }

  const arquivos = new Map(livros.map((l) => [l.id, JSON.stringify(l)]))
  const fichas: FichaLivro[] = livros.map((l) => ({
    id: l.id,
    versiculos: l.capitulos.map((c) => {
      const ultimo = c.versos[c.versos.length - 1]
      return ultimo.ate ?? ultimo.v
    }),
    letras: l.capitulos.reduce((a, c) => a + c.versos.reduce((b, v) => b + textoDasPartes(v.p).length, 0), 0),
    bytes: Buffer.byteLength(arquivos.get(l.id)!),
  }))
  const ficha: Traducao = {
    id: 'blivre',
    sigla: 'BLIVRE',
    nome: 'Bíblia Livre',
    descricao: 'Edição Textus Receptus, atualizada a partir da tradução de 1819 de João Ferreira de Almeida',
    autores: '© Diego Santos, Mario Sérgio e Marco Teles, fevereiro de 2018',
    site: 'http://sites.google.com/site/biblialivre/',
    licenca: { nome: 'Creative Commons Atribuição 3.0 Brasil', url: 'https://creativecommons.org/licenses/by/3.0/br/' },
    fonte: {
      nome: 'eBible.org, edição porbr2018',
      url: 'https://ebible.org/details.php?id=porbr2018',
      arquivo: ARQUIVO,
      sha256: SHA256,
      baixadaEm: '2026-12-22',
    },
    fonteAnterior: {
      nome: 'Projeto open-bibles, revisão anterior da Bíblia Livre',
      url: 'https://github.com/seven1m/open-bibles',
      sha256: '3d25649aa3c413a8793aa0e00902a55e429d5731498c56fb143503101a735ec7',
    },
    versao: sha([...arquivos.values()].join('\n')).slice(0, 10),
    livros: fichas,
    correcoes: correcoes.map((c) => ({
      ref: c.ref,
      tipo: c.tipo,
      antes: textoDasPartes(partes(c.de, c.ref)),
      depois: textoDasPartes(partes(c.para, c.ref)),
      motivo: c.motivo,
    })),
  }
  return { livros, arquivos, ficha }
}

/** Troca os livros de uma tradução em public/biblia e a ficha dela em src/conteudo. */
export function publicar({ arquivos, ficha }: { arquivos: Map<string, string>; ficha: { id: string; versao: string } }) {
  const base = join(RAIZ, 'public/biblia', ficha.id)
  if (existsSync(base)) rmSync(base, { recursive: true })
  mkdirSync(join(base, ficha.versao), { recursive: true })
  for (const [id, json] of arquivos) writeFileSync(join(base, ficha.versao, `${id}.json`), json)
  mkdirSync(join(RAIZ, 'src/conteudo'), { recursive: true })
  writeFileSync(join(RAIZ, `src/conteudo/${ficha.id}.json`), JSON.stringify(ficha) + '\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { ficha, ...resto } = importar()
  publicar({ ficha, ...resto })
  const versos = ficha.livros.reduce((a, l) => a + l.versiculos.reduce((x, y) => x + y, 0), 0)
  console.log(`${ficha.livros.length} livros, ${versos} versículos, versão ${ficha.versao}`)
}

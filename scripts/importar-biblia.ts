/**
 * Transforma o arquivo original de cada tradução (USFM) em um JSON por livro.
 * O texto entra como está na fonte. Só mudam os espaços e o que está em conteudo/ajustes-<id>.json, cada um com o motivo.
 * Uso: npm run biblia
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strFromU8, unzipSync } from 'fflate'
import { LIVROS } from '../src/nucleo/livros'
import { textoDasPartes } from '../src/nucleo/texto'
import type { AjusteDaVersao, FichaExtra, Livro, Parte, Traducao, Versiculo } from '../src/nucleo/tipos'
import { BASE, type IdVersao } from '../src/nucleo/versoes'
import { lerUsfm } from './usfm'

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Uma tradução nova entra aqui, com o arquivo em conteudo/fontes/<id> e os ajustes dela. */
export const FONTES: Record<IdVersao, { arquivo: string; sha256: string }> = {
  onbv: { arquivo: 'poronbv_usfm.zip', sha256: '5c6a40e11c423fd0c36f693a30e99ce8cf06587779493bea8691a2cf9d0612fe' },
  bpm: { arquivo: 'porbrbsl_usfm.zip', sha256: 'd8ce1748dd5321ad021b477018ec90cd4ba1f6a92b18a1494766d356315c9691' },
}
export const IDS = Object.keys(FONTES) as IdVersao[]

/** O número do último versículo de cada capítulo. As marcas e anotações da pessoa seguem esta numeração em todas as versões. */
export const NUMERACAO: Record<string, number[]> = JSON.parse(readFileSync(join(RAIZ, 'conteudo/numeracao.json'), 'utf8'))

export const sha = (dados: string | Uint8Array) => createHash('sha256').update(dados).digest('hex')

/** Os livros de um arquivo do eBible.org, pelo código. Só lê: nada do arquivo é executado. */
export function abrirFonte(id: IdVersao): Map<string, string> {
  const { arquivo, sha256 } = FONTES[id]
  const zip = readFileSync(join(RAIZ, 'conteudo/fontes', id, arquivo))
  if (sha(zip) !== sha256) throw new Error(`${arquivo}: o original mudou, com SHA-256 diferente do registrado.`)
  const livros = new Map<string, string>()
  for (const [nome, bytes] of Object.entries(unzipSync(zip))) {
    const m = /^\d+-([A-Z0-9]{3})(\w+)\.usfm$/.exec(nome)
    if (m && arquivo.startsWith(m[2])) livros.set(m[1], strFromU8(bytes))
  }
  return livros
}
export const lerAjustes = (id: IdVersao): AjusteDaVersao[] => JSON.parse(readFileSync(join(RAIZ, `conteudo/ajustes-${id}.json`), 'utf8'))

const SO_NOTA = 'Nesta versão, este versículo está só na nota.'
/** O que o programa que traduziu a Bíblia Portuguesa Mundial deixou no fim de alguns versículos: um sinal ou um recado dele. */
const SOBRA = /\s*(?:```\w*|Aqui está a tradução [^“”]*USFM[^“”]*:)\s*$/

export interface Importacao {
  livros: Livro[]
  arquivos: Map<string, string>
  /** A mudança em qualquer letra muda este código. Faz parte do endereço dos arquivos. */
  versao: string
}

export function importar(id: IdVersao, fonte = abrirFonte(id), ajustes = lerAjustes(id)): Importacao {
  const falta = new Set(ajustes)
  const usar = (ref: string, tipo: AjusteDaVersao['tipo']) => {
    const a = ajustes.find((x) => x.ref === ref && x.tipo === tipo)
    if (!a) throw new Error(`${id} ${ref}: “${tipo}” sem registro em conteudo/ajustes-${id}.json.`)
    falta.delete(a)
    return a
  }
  const corrigir = (ref: string, texto: string) => {
    const a = ajustes.find((x) => x.ref === ref && (x.tipo === 'digitacao' || x.tipo === 'aspas'))
    if (!a) return texto
    if (texto.split(a.de!).length !== 2) throw new Error(`${id} ${ref}: “${a.de}” tinha que aparecer uma vez.`)
    usar(ref, a.tipo)
    return texto.replace(a.de!, a.por!)
  }
  const livros: Livro[] = LIVROS.map((l) => {
    const bruto = fonte.get(l.id)
    if (!bruto) throw new Error(`${id}: falta o livro ${l.id}.`)
    const semSobra = (ref: string, texto: string) => {
      if (!texto.includes('`') && !ajustes.some((a) => a.ref === ref && a.tipo === 'sobra')) return texto
      const limpo = texto.replace(SOBRA, '')
      if (limpo !== texto) usar(ref, 'sobra')
      return limpo
    }
    const { capitulos, id: lido } = lerUsfm(bruto, (ref, texto) => corrigir(ref, semSobra(ref, texto)))
    if (lido !== l.id) throw new Error(`${id}: esperava ${l.id} e veio ${lido}.`)
    return { id: l.id, capitulos }
  })

  const daVersao = (ref: string) => {
    const [l, c, v] = ref.split('.')
    const versos = livros.find((x) => x.id === l)!.capitulos[Number(c) - 1].versos
    return { versos, v: Number(v), i: versos.findIndex((x) => x.v === Number(v)) }
  }
  // Depois de ler tudo: o que a pessoa marca vale para todas as versões, então todas usam a mesma numeração.
  for (const a of ajustes.filter((x) => x.tipo === 'numero')) {
    usar(a.ref, a.tipo)
    const de = daVersao(a.ref)
    const para = daVersao(a.para!)
    if (de.i < 0) throw new Error(`${id} ${a.ref}: não achei o versículo.`)
    const [saiu] = de.versos.splice(de.i, 1)
    const la = para.versos[para.i] as Versiculo | undefined
    const nota: Parte[] = a.nota ? [{ n: a.nota }] : []
    if (la && textoDasPartes(la.p)) la.p.push(...depois(saiu.p), ...nota)
    else if (la) la.p = [...saiu.p, ...la.p, ...nota]
    else para.versos.push({ v: para.v, p: [...saiu.p, ...nota] })
  }
  for (const a of ajustes.filter((x) => x.tipo === 'troca')) {
    usar(a.ref, a.tipo)
    const [um, outro] = [daVersao(a.ref), daVersao(a.para!)]
    const [x, y] = [um.versos[um.i], outro.versos[outro.i]]
    const era = (v: number): Parte => ({ n: `Na numeração desta versão, este é o versículo ${v}.` })
    ;[x.p, y.p] = [[...y.p, era(y.v)], [...x.p, era(x.v)]]
  }
  for (const a of ajustes.filter((x) => x.tipo === 'nota')) {
    usar(a.ref, a.tipo)
    const { versos, i } = daVersao(a.ref)
    versos[i].p.push({ n: a.nota! })
  }

  for (const l of livros) {
    const numeros = NUMERACAO[l.id]
    if (l.capitulos.length !== numeros.length) throw new Error(`${id} ${l.id}: os capítulos não são os da numeração do app.`)
    l.capitulos.forEach((cap, i) => {
      if (cap.versos.map((x) => x.v).join() !== Array.from({ length: numeros[i] }, (_, k) => k + 1).join()) throw new Error(`${id} ${l.id} ${i + 1}: os versículos não são os da numeração do app.`)
      for (const x of cap.versos) {
        if (textoDasPartes(x.p)) continue
        usar(`${l.id}.${i + 1}.${x.v}`, 'so-na-nota')
        x.p.unshift({ o: SO_NOTA })
      }
    })
  }
  if (falta.size) throw new Error(`${id}: ajustes que não serviram: ${[...falta].map((a) => a.ref).join(', ')}`)

  const arquivos = new Map(livros.map((l) => [l.id, JSON.stringify(l)]))
  return { livros, arquivos, versao: sha([...arquivos.values()].join('\n')).slice(0, 10) }
}

/** O versículo que se junta a outro começa depois de um espaço. */
const depois = ([primeira, ...resto]: Parte[]): Parte[] => (typeof primeira === 'string' ? [` ${primeira}`, ...resto] : [' ', primeira, ...resto])

/** A ficha da versão em que o app se apoia: além do endereço e do tamanho, os capítulos e as letras de cada livro. */
export const fichaDaBase = ({ livros, arquivos, versao }: Importacao): Traducao => ({
  id: BASE,
  versao,
  livros: livros.map((l) => ({
    id: l.id,
    versiculos: NUMERACAO[l.id],
    letras: l.capitulos.reduce((a, c) => a + c.versos.reduce((b, v) => b + textoDasPartes(v.p).length, 0), 0),
    bytes: Buffer.byteLength(arquivos.get(l.id)!),
  })),
})
export const fichaExtra = (id: IdVersao, { arquivos, versao }: Importacao): FichaExtra => ({ id, versao, bytes: Object.fromEntries([...arquivos].map(([l, json]) => [l, Buffer.byteLength(json)])) })

/** Troca os livros de uma versão em public/biblia e a ficha dela em src/conteudo. */
function publicar(id: IdVersao) {
  const tudo = importar(id)
  const base = join(RAIZ, 'public/biblia', id)
  if (existsSync(base)) rmSync(base, { recursive: true })
  mkdirSync(join(base, tudo.versao), { recursive: true })
  for (const [l, json] of tudo.arquivos) writeFileSync(join(base, tudo.versao, `${l}.json`), json)
  mkdirSync(join(RAIZ, 'src/conteudo'), { recursive: true })
  writeFileSync(join(RAIZ, `src/conteudo/${id}.json`), JSON.stringify(id === BASE ? fichaDaBase(tudo) : fichaExtra(id, tudo)) + '\n')
  const bytes = [...tudo.arquivos.values()].reduce((a, x) => a + Buffer.byteLength(x), 0)
  console.log(`${id}: ${tudo.livros.length} livros, ${(bytes / 1e6).toFixed(1)} MB, versão ${tudo.versao}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) IDS.forEach(publicar)

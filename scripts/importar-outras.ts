/**
 * As outras versões completas de licença livre: Nova Bíblia Viva e Bíblia Portuguesa Mundial.
 * O texto entra como está na fonte. Só mudam os espaços e o que está em conteudo/ajustes-onbv.json e conteudo/ajustes-bpm.json.
 * Uso: npm run biblia
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LIVROS } from '../src/nucleo/livros'
import { totalVersiculos } from '../src/nucleo/referencia'
import { textoDasPartes } from '../src/nucleo/texto'
import type { AjusteDaVersao, FichaExtra, Livro, Parte, Versiculo } from '../src/nucleo/tipos'
import { abrirZip, publicar, RAIZ, sha } from './importar-biblia'
import { lerUsfm } from './usfm'

export const OUTRAS = [
  { id: 'onbv', arquivo: 'poronbv_usfm.zip', sha256: '5c6a40e11c423fd0c36f693a30e99ce8cf06587779493bea8691a2cf9d0612fe' },
  { id: 'bpm', arquivo: 'porbrbsl_usfm.zip', sha256: 'd8ce1748dd5321ad021b477018ec90cd4ba1f6a92b18a1494766d356315c9691' },
] as const
export type Outra = (typeof OUTRAS)[number]['id']

export const abrirOutra = (id: Outra) => {
  const f = OUTRAS.find((o) => o.id === id)!
  return abrirZip(id, f.arquivo, f.sha256)
}
export const lerAjustesDaVersao = (id: Outra): AjusteDaVersao[] => JSON.parse(readFileSync(join(RAIZ, `conteudo/ajustes-${id}.json`), 'utf8'))

const SO_NOTA = 'Nesta versão, este versículo está só na nota.'
/** Sobra de um programa de computador no fim de uma linha. */
const SOBRA = /\s*```\w*\s*$/

export interface OutraImportada {
  livros: Livro[]
  arquivos: Map<string, string>
  ficha: FichaExtra
}

export function importarOutra(id: Outra, fonte = abrirOutra(id), ajustes = lerAjustesDaVersao(id)): OutraImportada {
  const falta = new Set(ajustes)
  const usar = (ref: string, tipo: AjusteDaVersao['tipo']) => {
    const a = ajustes.find((x) => x.ref === ref && x.tipo === tipo)
    if (!a) throw new Error(`${id} ${ref}: “${tipo}” sem registro em conteudo/ajustes-${id}.json.`)
    falta.delete(a)
    return a
  }
  const livros: Livro[] = LIVROS.map((l) => {
    const bruto = fonte.get(l.id)
    if (!bruto) throw new Error(`${id}: falta o livro ${l.id}.`)
    const { capitulos, id: lido } = lerUsfm(bruto, (ref, texto) => {
      if (!texto.includes('`')) return { bruto: texto }
      usar(ref, 'sobra')
      return { bruto: texto.replace(SOBRA, '') }
    })
    if (lido !== l.id) throw new Error(`${id}: esperava ${l.id} e veio ${lido}.`)
    return { id: l.id, capitulos }
  })

  const daVersao = (ref: string) => {
    const [l, c, v] = ref.split('.')
    const versos = livros.find((x) => x.id === l)!.capitulos[Number(c) - 1].versos
    return { versos, v: Number(v), i: versos.findIndex((x) => x.v === Number(v)) }
  }
  // Depois de ler tudo: a numeração do app é a da Bíblia Livre, e o que a pessoa marca vale para todas as versões.
  for (const a of ajustes.filter((x) => x.tipo === 'numero')) {
    usar(a.ref, a.tipo)
    const de = daVersao(a.ref)
    const para = daVersao(a.para!)
    const [saiu] = de.versos.splice(de.i, 1)
    if (!saiu) throw new Error(`${id} ${a.ref}: não achei o versículo.`)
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

  for (const l of livros)
    l.capitulos.forEach((cap, i) => {
      const numeros = cap.versos.map((x) => x.v)
      if (numeros.join() !== Array.from({ length: totalVersiculos(l.id, i + 1) }, (_, k) => k + 1).join()) throw new Error(`${id} ${l.id} ${i + 1}: os versículos não são os da Bíblia Livre.`)
      for (const x of cap.versos) {
        if (textoDasPartes(x.p)) continue
        usar(`${l.id}.${i + 1}.${x.v}`, 'so-na-nota')
        x.p.unshift({ o: SO_NOTA })
      }
    })
  if (falta.size) throw new Error(`${id}: ajustes que não serviram: ${[...falta].map((a) => a.ref).join(', ')}`)

  const arquivos = new Map(livros.map((l) => [l.id, JSON.stringify(l)]))
  const versao = sha([...arquivos.values()].join('\n')).slice(0, 10)
  return { livros, arquivos, ficha: { id, versao, bytes: Object.fromEntries([...arquivos].map(([l, json]) => [l, Buffer.byteLength(json)])) } }
}

/** O versículo que se junta a outro começa depois de um espaço. */
const depois = ([primeira, ...resto]: Parte[]): Parte[] => (typeof primeira === 'string' ? [` ${primeira}`, ...resto] : [' ', primeira, ...resto])

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const { id } of OUTRAS) {
    const tudo = importarOutra(id)
    publicar(tudo)
    const bytes = Object.values(tudo.ficha.bytes).reduce((a, b) => a + b, 0)
    console.log(`${id}: ${tudo.livros.length} livros, ${(bytes / 1e6).toFixed(1)} MB, versão ${tudo.ficha.versao}`)
  }
}

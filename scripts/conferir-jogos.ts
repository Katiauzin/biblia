/** Confere o conteúdo dos minigames no texto importado. Uso: npx tsx scripts/conferir-jogos.ts [pasta] */
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { miolo, montarGrade, naGrade, palavrasDe, pedacos, type Embaralhado, type Lacuna, type Linha, type Par, type Personagem, type TemaDaGrade } from '../src/nucleo/jogos'
import { NIVEIS } from '../src/nucleo/perguntas'
import { lerCodigo } from '../src/nucleo/referencia'
import { normalizar, textoDe } from '../src/nucleo/texto'
import { codigoTrecho, compararTrechos, lerTrecho, versosDoTrecho } from '../src/nucleo/trecho'
import { capitulo, type Achado } from './conferir-perguntas'

export interface Conteudo {
  personagens: Personagem[]
  lacunas: Lacuna[]
  embaralhados: Embaralhado[]
  linhas: Linha[]
  pares: Par[]
  temas: TemaDaGrade[]
}
export const PARTES = ['personagens', 'lacunas', 'embaralhados', 'linhas', 'pares', 'temas'] as const

const bloqueios = JSON.parse(readFileSync('conteudo/bloqueios.json', 'utf8')) as { ref: string; ate?: number; valeEm: string[] }[]

/** Nulo quando está tudo certo com a referência. */
function problemaNaRef(ref: string, max = 12): string | null {
  const t = lerTrecho(ref)
  if (!t || !t.vs.length || codigoTrecho(t) !== ref) return `referência não existe ou está fora do padrão: ${ref}`
  if (t.vs.length > max) return `referência com mais de ${max} versículos: ${ref}`
  if (versosDoTrecho(capitulo(t.l, t.c), t).some((v) => !textoDe(v) || v.aviso)) return `versículo sem texto, cortado ou de outra revisão: ${ref}`
  const presa = bloqueios.some((b) => {
    const de = lerCodigo(b.ref)!
    return b.valeEm.includes('jogos') && de.l === t.l && de.c === t.c && t.vs.some((v) => v >= de.v && v <= (b.ate ?? de.v))
  })
  return presa ? `trecho bloqueado para os jogos: ${ref}` : null
}
const textoDaRef = (ref: string) => {
  const t = lerTrecho(ref)!
  return versosDoTrecho(capitulo(t.l, t.c), t).map(textoDe).join(' ')
}
const tem = (texto: string, palavra: string) => normalizar(texto).split(/[^\p{L}\p{N}]+/u).includes(normalizar(palavra))
const temNome = (texto: string, nome: string) => ` ${normalizar(texto).replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${normalizar(nome).replace(/[^\p{L}\p{N}]+/gu, ' ')} `)
const frases = (s: string) => s.split(/[.!?]+(?=\s|$)/).filter((x) => x.trim()).length

export function conferirJogos(c: Partial<Conteudo>): { erros: Achado[]; avisos: Achado[] } {
  const erros: Achado[] = []
  const avisos: Achado[] = []
  const para = (id: string) => ({
    erro: (motivo: string | null, ruim: unknown) => void (ruim && erros.push({ id, motivo: motivo ?? '' })),
    aviso: (motivo: string, ruim: unknown) => void (ruim && avisos.push({ id, motivo })),
  })
  for (const parte of PARTES) {
    const ids = (c[parte] ?? []).map((x) => x.id)
    ids.forEach((id, i) => {
      para(`${parte}/${id}`).erro('id repetido', ids.indexOf(id) !== i)
      para(`${parte}/${id}`).erro('id fora do padrão', !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id))
    })
  }
  const semTravessao = (id: string, ...s: string[]) => para(id).erro('travessão no texto', s.some((x) => /[—–]/.test(x)))

  for (const p of c.personagens ?? []) {
    const { erro, aviso } = para(`personagens/${p.id}`)
    erro('precisa de 5 dicas', p.dicas.length !== 5)
    erro('precisa de 5 outros nomes, todos diferentes', new Set([p.nome, ...p.outros].map(normalizar)).size !== 6)
    erro('o resumo precisa ter 1 ou 2 frases, até 240 letras', p.resumo.length > 240 || frases(p.resumo) < 1 || frases(p.resumo) > 2)
    semTravessao(`personagens/${p.id}`, p.resumo, ...p.dicas.map((d) => d.texto))
    p.dicas.forEach((d, i) => {
      erro(`dica ${i + 1}: ${problemaNaRef(d.ref)}`, problemaNaRef(d.ref))
      erro(`dica ${i + 1} com mais de 140 letras`, d.texto.length > 140)
      erro(`dica ${i + 1} entrega o nome`, temNome(d.texto, p.nome.split(',')[0]))
      aviso(`dica ${i + 1} cita um dos outros nomes`, p.outros.some((o) => temNome(d.texto, o.split(',')[0])))
    })
  }
  const usados = new Map<string, string>()
  const versiculo = (id: string, ref: string): string | null => {
    const { erro, aviso } = para(id)
    const ruim = problemaNaRef(ref, 1)
    erro(ruim, ruim)
    if (ruim) return null
    aviso(`o mesmo versículo está em ${usados.get(ref)}`, usados.has(ref))
    usados.set(ref, id)
    const texto = textoDaRef(ref)
    erro('aspas sem par', (texto.match(/“/g)?.length ?? 0) !== (texto.match(/”/g)?.length ?? 0))
    return texto
  }
  for (const x of c.lacunas ?? []) {
    const id = `lacunas/${x.id}`
    const { erro } = para(id)
    erro('nível desconhecido', !NIVEIS.includes(x.nivel))
    const texto = versiculo(id, x.ref)
    if (!texto) continue
    const p = palavrasDe(texto)
    erro(`a palavra ${x.i} é "${miolo(p[x.i] ?? '')}", e não "${x.palavra}"`, miolo(p[x.i] ?? '') !== x.palavra)
    erro('a palavra aparece mais de uma vez no versículo', p.filter((w) => normalizar(miolo(w)) === normalizar(x.palavra)).length > 1)
    erro('palavra curta demais', x.palavra.length < 3)
    erro('precisa de 3 outras palavras, diferentes entre si e da certa', x.outras.length !== 3 || new Set([x.palavra, ...x.outras].map(normalizar)).size !== 4)
    erro('uma das outras palavras já está no versículo', x.outras.some((o) => tem(texto, o)))
    erro('maiúscula denuncia a certa', x.outras.some((o) => /^\p{Lu}/u.test(o) !== /^\p{Lu}/u.test(x.palavra)))
    erro('versículo curto ou longo demais (6 a 34 palavras)', p.length < 6 || p.length > 34)
  }
  for (const x of c.embaralhados ?? []) {
    const id = `embaralhados/${x.id}`
    const { erro, aviso } = para(id)
    erro('nível desconhecido', !NIVEIS.includes(x.nivel))
    const texto = versiculo(id, x.ref)
    if (!texto) continue
    const n = palavrasDe(texto).length
    erro('cortes fora de ordem ou fora do versículo', x.cortes.some((k, i) => k <= (x.cortes[i - 1] ?? 0) || k >= n))
    const ps = pedacos(texto, x.cortes)
    erro(`precisa de 4 a 8 pedaços, tem ${ps.length}`, ps.length < 4 || ps.length > 8)
    erro(`pedaço com mais de 34 letras: ${ps.find((s) => s.length > 34)}`, ps.some((s) => s.length > 34))
    aviso('pedaço de uma letra só', ps.some((s) => miolo(s).length < 2))
    erro('ordem aceita que não usa todos os pedaços', x.tambem?.some((o) => [...o].sort((a, b) => a - b).join() !== ps.map((_, i) => i).join()))
  }
  for (const x of c.linhas ?? []) {
    const { erro } = para(`linhas/${x.id}`)
    erro('precisa de 5 a 7 acontecimentos', x.eventos.length < 5 || x.eventos.length > 7)
    erro('a fonte precisa começar com "Conforme"', !/^Conforme /.test(x.fonte))
    semTravessao(`linhas/${x.id}`, x.titulo, ...x.eventos.map((e) => e.texto))
    x.eventos.forEach((e, i) => {
      const ruim = problemaNaRef(e.ref)
      erro(`${i + 1}: ${ruim}`, ruim)
      erro(`${i + 1}: texto com mais de 80 letras`, e.texto.length > 80)
      erro(`${i + 1}: "antes", "depois" ou "primeiro" entregam a ordem`, /\b(antes|depois|primeir[oa]|por fim|em seguida|finalmente)\b/i.test(e.texto))
      const antes = x.eventos[i - 1] && lerTrecho(x.eventos[i - 1].ref)
      const t = lerTrecho(e.ref)
      erro(`${i + 1}: a referência não vem depois da anterior`, antes && t && compararTrechos(antes, t) >= 0)
    })
  }
  const fatos = new Set<string>()
  for (const x of c.pares ?? []) {
    const { erro } = para(`pares/${x.id}`)
    const ruim = problemaNaRef(x.ref)
    erro(ruim, ruim)
    erro('acontecimento com mais de 48 letras', x.acontecimento.length > 48)
    erro('nome com mais de 22 letras', x.personagem.length > 22)
    erro('o acontecimento entrega o nome', temNome(x.acontecimento, x.personagem.split(',')[0]))
    erro('acontecimento repetido', fatos.has(normalizar(x.acontecimento)))
    fatos.add(normalizar(x.acontecimento))
    semTravessao(`pares/${x.id}`, x.acontecimento)
  }
  for (const x of c.temas ?? []) {
    const { erro } = para(`temas/${x.id}`)
    erro('precisa de 12 a 15 palavras', x.palavras.length < 12 || x.palavras.length > 15)
    const g = x.palavras.map((p) => naGrade(p.texto))
    x.palavras.forEach((p, i) => {
      const ruim = problemaNaRef(p.ref)
      erro(`${p.texto}: ${ruim}`, ruim)
      erro(`${p.texto}: precisa ter de 4 a 10 letras na grade`, g[i].length < 4 || g[i].length > 10)
      erro(`${p.texto}: está dentro de outra palavra do tema`, g.some((o, j) => j !== i && (o.includes(g[i]) || o.includes([...g[i]].reverse().join('')))))
      if (!ruim) erro(`${p.texto}: não aparece em ${p.ref}`, !temNome(textoDaRef(p.ref), p.texto))
    })
    for (let s = 0; s < 40; s++) {
      try {
        montarGrade(x, 8, s)
      } catch {
        erro(`a grade não monta com a semente ${s}`, true)
        break
      }
    }
  }
  return { erros, avisos }
}

export const lerJogos = (pasta = 'conteudo/jogos') =>
  Object.fromEntries(PARTES.filter((p) => existsSync(`${pasta}/${p}.json`)).map((p) => [p, JSON.parse(readFileSync(`${pasta}/${p}.json`, 'utf8'))])) as Partial<Conteudo>

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const c = lerJogos(process.argv[2])
  const { erros, avisos } = conferirJogos(c)
  for (const e of erros) console.log(`ERRO  ${e.id}: ${e.motivo}`)
  for (const a of avisos) console.log(`aviso ${a.id}: ${a.motivo}`)
  console.log(PARTES.map((p) => `${p} ${c[p]?.length ?? 0}`).join(', '), `| ${erros.length} erros, ${avisos.length} avisos`)
  process.exitCode = erros.length ? 1 : 0
}

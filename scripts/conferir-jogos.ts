/** Confere o conteúdo dos minigames no texto importado. Uso: npx tsx scripts/conferir-jogos.ts [pasta] */
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { miolo, montarGrade, naGrade, palavrasDe, pedacos, type Afirmacao, type Embaralhado, type Fala, type Lacuna, type Linha, type PalavraDoDia, type Par, type Personagem, type Pista, type Quadro, type TemaDaGrade } from '../src/nucleo/jogos'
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
  afirmacoes: Afirmacao[]
  falas: Fala[]
  palavras: PalavraDoDia[]
  pistas: Pista[]
  quadros: Quadro[]
}
export const PARTES = ['personagens', 'lacunas', 'embaralhados', 'linhas', 'pares', 'temas', 'afirmacoes', 'falas', 'palavras', 'pistas', 'quadros'] as const

const bloqueios = JSON.parse(readFileSync('conteudo/bloqueios.json', 'utf8')) as { ref: string; ate?: number; valeEm: string[] }[]

/** Nulo quando está tudo certo com a referência. */
export function problemaNaRef(ref: string, max = 12): string | null {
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
export const textoDaRef = (ref: string) => {
  const t = lerTrecho(ref)!
  return versosDoTrecho(capitulo(t.l, t.c), t).map(textoDe).join(' ')
}
const tem = (texto: string, palavra: string) => normalizar(texto).split(/[^\p{L}\p{N}]+/u).includes(normalizar(palavra))
export const temNome = (texto: string, nome: string) => ` ${normalizar(texto).replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${normalizar(nome).replace(/[^\p{L}\p{N}]+/gu, ' ')} `)
export const frases = (s: string) => s.split(/[.!?]+(?=\s|$)/).filter((x) => x.trim()).length

export function conferirJogos(c: Partial<Conteudo>): { erros: Achado[]; avisos: Achado[] } {
  const erros: Achado[] = []
  const avisos: Achado[] = []
  const para = (id: string) => ({
    erro: (motivo: string | null, ruim: unknown) => void (ruim && erros.push({ id, motivo: motivo ?? '' })),
    aviso: (motivo: string, ruim: unknown) => void (ruim && avisos.push({ id, motivo })),
  })
  for (const parte of PARTES) {
    const ids = (c[parte] ?? []).map((x) => ('id' in x ? x.id : naGrade(x.palavra).toLowerCase()))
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
  const ditas = new Set<string>()
  for (const x of c.afirmacoes ?? []) {
    const { erro } = para(`afirmacoes/${x.id}`)
    erro('nível desconhecido', !NIVEIS.includes(x.nivel))
    erro('afirmação repetida', ditas.has(normalizar(x.texto)))
    ditas.add(normalizar(x.texto))
    for (const m of problemasDaAfirmacao(x)) erro(m, true)
  }
  const falas = new Set<string>()
  for (const x of c.falas ?? []) {
    const { erro } = para(`falas/${x.id}`)
    erro('nível desconhecido', !NIVEIS.includes(x.nivel))
    erro('fala repetida', falas.has(`${x.ref}/${x.de}`))
    falas.add(`${x.ref}/${x.de}`)
    for (const m of problemasDaFala(x)) erro(m, true)
  }
  for (const x of c.palavras ?? []) {
    const { erro } = para(`palavras/${x.palavra}`)
    const ruim = problemaNaRef(x.ref, 1)
    erro(ruim, ruim)
    erro('precisa de 5 letras, sem hífen', !/^\p{L}{5}$/u.test(x.palavra.normalize('NFC')))
    if (!ruim) erro(`não aparece em ${x.ref}`, !temNome(textoDaRef(x.ref), x.palavra))
  }
  for (const x of c.pistas ?? []) {
    const { erro } = para(`pistas/${x.palavra}`)
    const ruim = problemaNaRef(x.ref)
    erro(ruim, ruim)
    erro('precisa ter de 3 a 10 letras, sem espaço nem hífen', !/^\p{L}{3,10}$/u.test(x.palavra.normalize('NFC')))
    erro('pista com mais de 70 letras', x.pista.length > 70)
    erro('a pista entrega a palavra', temNome(x.pista, x.palavra))
    semTravessao(`pistas/${x.palavra}`, x.pista)
    if (!ruim) erro(`não aparece em ${x.ref}`, !temNome(textoDaRef(x.ref), x.palavra))
  }
  for (const x of c.quadros ?? []) {
    const { erro } = para(`quadros/${x.id}`)
    erro('nível desconhecido', !NIVEIS.includes(x.nivel))
    erro('precisa de 4 grupos de 4', x.grupos.length !== 4 || x.grupos.some((g) => g.itens.length !== 4))
    const itens = x.grupos.flatMap((g) => g.itens)
    erro('nome repetido no quadro', new Set(itens.map(normalizar)).size !== itens.length)
    erro(`nome com mais de 13 letras: ${itens.find((i) => i.length > 13)}`, itens.some((i) => i.length > 13))
    for (const g of x.grupos) {
      erro(`nome do grupo com mais de 36 letras: ${g.nome}`, g.nome.length > 36)
      erro(`${g.nome}: a explicação precisa ter 1 ou 2 frases, até 200 letras`, g.explicacao.length > 200 || frases(g.explicacao) < 1 || frases(g.explicacao) > 2)
      semTravessao(`quadros/${x.id}`, g.nome, g.explicacao, ...g.itens)
      const ruins = g.refs.map((r) => problemaNaRef(r, 30)).filter(Boolean)
      erro(`${g.nome}: ${ruins[0]}`, ruins.length)
      erro(`${g.nome}: precisa de 1 a 4 referências`, g.refs.length < 1 || g.refs.length > 4)
      if (!ruins.length) for (const i of g.itens) erro(`${g.nome}: ${i} não aparece em ${g.refs.join(', ')}`, !g.refs.some((r) => temNome(textoDaRef(r), i)))
    }
  }
  return { erros, avisos }
}

/** Verdadeiro ou falso, nos jogos e na trilha. */
export function problemasDaAfirmacao(x: Pick<Afirmacao, 'texto' | 'explicacao' | 'ref' | 'evidencia'>): string[] {
  const ruim = problemaNaRef(x.ref)
  return [
    ruim,
    !/^[\p{Lu}“\d].*\.$/u.test(x.texto) && 'a afirmação começa com maiúscula e termina com ponto',
    x.texto.length > 130 && 'afirmação com mais de 130 letras',
    (x.explicacao.length > 200 || frases(x.explicacao) < 1 || frases(x.explicacao) > 2) && 'a explicação precisa ter 1 ou 2 frases, até 200 letras',
    /[—–]/.test(x.texto + x.explicacao) && 'travessão no texto',
    !ruim && (x.evidencia.length < 8 || !textoDaRef(x.ref).includes(x.evidencia)) && 'a evidência não está, letra por letra, na referência',
  ].filter((m) => typeof m === 'string')
}

/** Quem disse?, nos jogos e na trilha. */
export function problemasDaFala(x: Pick<Fala, 'ref' | 'de' | 'ate' | 'quem' | 'outros' | 'contexto'>): string[] {
  const ruim = problemaNaRef(x.ref, 1)
  if (ruim) return [ruim]
  const p = palavrasDe(textoDaRef(x.ref))
  const fala = p.slice(x.de, x.ate + 1).join(' ')
  const nomes = [x.quem, ...x.outros]
  return [
    !(x.de >= 0 && x.ate < p.length && x.ate - x.de >= 2 && x.ate - x.de < 28) && 'a fala precisa ter de 3 a 28 palavras do versículo',
    new Set(nomes.map(normalizar)).size !== 4 && 'precisa de 4 nomes diferentes',
    nomes.some((n) => n.length > 32) && 'nome com mais de 32 letras',
    temNome(fala, x.quem.split(',')[0]) && 'a fala entrega o nome',
    (x.contexto.length > 160 || frases(x.contexto) !== 1 || !/\.$/.test(x.contexto)) && 'o contexto é uma frase, até 160 letras',
    /[—–]/.test(x.contexto) && 'travessão no texto',
  ].filter((m) => typeof m === 'string')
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

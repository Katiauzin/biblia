/** Confere as perguntas do quiz no texto importado. Uso: npx tsx scripts/conferir-perguntas.ts [arquivo.json] */
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { NIVEIS, TEMAS, type Nivel, type Pergunta, type Tema } from '../src/nucleo/perguntas'
import { lerCodigo } from '../src/nucleo/referencia'
import { normalizar, textoDe } from '../src/nucleo/texto'
import type { Capitulo, Livro, Traducao } from '../src/nucleo/tipos'
import { codigoTrecho, lerTrecho, versosDoTrecho } from '../src/nucleo/trecho'
import { BASE } from '../src/nucleo/versoes'

/** Quantas perguntas de cada tema, em fácil, médio e difícil. Soma 452. */
export const TABELA: Record<Tema, [number, number, number]> = {
  personagens: [26, 28, 20],
  milagres: [22, 23, 16],
  parabolas: [19, 20, 13],
  reis: [21, 27, 20],
  profetas: [22, 26, 19],
  'vida-de-jesus': [28, 27, 19],
  cartas: [18, 21, 17],
}

/** A mesma pessoa ou lugar com outro nome. Dois do mesmo grupo nunca aparecem juntos nas alternativas. */
const MESMO: string[][] = [
  ['Pedro', 'Simão Pedro', 'Cefas', 'Simão, filho de Jonas'],
  ['Paulo', 'Saulo'],
  ['Jacó', 'Israel'],
  ['Abraão', 'Abrão'],
  ['Sara', 'Sarai'],
  ['Mateus', 'Levi, filho de Alfeu'],
  ['Tomé', 'Dídimo'],
  ['Daniel', 'Beltessazar'],
  ['Hananias', 'Sadraque'],
  ['Misael', 'Mesaque'],
  ['Azarias', 'Abednego', 'Abede-Nego'],
  ['Uzias', 'Azarias'],
  ['Gideão', 'Jerubaal'],
  ['Jetro', 'Reuel'],
  ['Tabita', 'Dorcas'],
  ['Ester', 'Hadassa'],
  ['Salomão', 'Jedidias'],
  ['Barnabé', 'José, chamado Barnabé'],
  ['João Marcos', 'Marcos'],
  ['Silas', 'Silvano'],
  ['Bartolomeu', 'Natanael'],
  ['Joaquim', 'Jeconias'],
  ['Jeoaquim', 'Eliaquim'],
  ['Zedequias', 'Matanias'],
  ['Mar da Galileia', 'Lago de Genesaré', 'Mar de Tiberíades'],
  ['Jerusalém', 'Sião', 'Cidade de Davi'],
  ['Belém', 'Efrata'],
  ['Horebe', 'Sinai'],
]

const NUMEROS = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove', 'vinte']
/** Para comparar: sem acento, artigo, preposição do começo nem diferença entre 7 e sete. */
const limpo = (s: string) =>
  normalizar(s)
    .replace(/\b\d{1,2}\b/g, (n) => normalizar(NUMEROS[Number(n)] ?? n))
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/^\s*(?:o|a|os|as|um|uma|em|no|na|nos|nas|de|do|da)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
const palavras = (s: string) => limpo(s).split(' ').filter((w) => w.length > 2)
const frases = (s: string) => s.replace(/\d\.\d/g, '').split(/[.!?]+(?=\s|$)/).filter((x) => x.trim()).length

function semelhanca(a: string, b: string): number {
  const pares = (s: string) => {
    const t = limpo(s)
    return new Set(Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2)))
  }
  const [x, y] = [pares(a), pares(b)]
  const comum = [...x].filter((p) => y.has(p)).length
  return (2 * comum) / (x.size + y.size || 1)
}

const ficha = JSON.parse(readFileSync(`src/conteudo/${BASE}.json`, 'utf8')) as Traducao
const bloqueios = JSON.parse(readFileSync('conteudo/bloqueios.json', 'utf8')) as { ref: string; ate?: number; valeEm: string[] }[]
const abertos = new Map<string, Livro>()
export function capitulo(l: string, c: number): Capitulo {
  if (!abertos.has(l)) abertos.set(l, JSON.parse(readFileSync(`public/biblia/${BASE}/${ficha.versao}/${l}.json`, 'utf8')))
  return abertos.get(l)!.capitulos[c - 1]
}
let tudo: Set<string> | undefined
const vocabulario = () => (tudo ??= new Set(ficha.livros.flatMap((f) => f.versiculos.flatMap((_, i) => capitulo(f.id, i + 1).versos.flatMap((v) => normalizar(textoDe(v)).split(/[^\p{L}\p{N}]+/u))))))

export interface Achado {
  id: string
  motivo: string
}

/** `erros` reprovam. `avisos` pedem que alguém olhe e diga por que está certo assim. */
export function conferir(lista: Pergunta[], bancoInteiro = false): { erros: Achado[]; avisos: Achado[] } {
  const erros: Achado[] = []
  const avisos: Achado[] = []
  const visto = { id: new Map<string, string>(), fato: new Map<string, string>(), pergunta: new Map<string, string>() }

  for (const p of lista) {
    const erro = (motivo: string, ruim: boolean) => void (ruim && erros.push({ id: p.id, motivo }))
    const aviso = (motivo: string, ruim: boolean) => void (ruim && avisos.push({ id: p.id, motivo }))

    const faltam = (['id', 'tema', 'nivel', 'pergunta', 'resposta', 'explicacao', 'referencia', 'evidencia', 'fato'] as const).filter((k) => typeof p[k] !== 'string' || p[k] !== p[k].trim() || !p[k])
    if (faltam.length || !Array.isArray(p.alternativas)) {
      erros.push({ id: String(p.id), motivo: `campo vazio, com espaço sobrando ou do tipo errado: ${faltam.join(', ') || 'alternativas'}` })
      continue
    }
    erro('tema ou nível desconhecido', !TEMAS.includes(p.tema) || !NIVEIS.includes(p.nivel))
    erro('id fora do padrão tema-001', !new RegExp(`^${p.tema}-\\d{3}$`).test(p.id))
    for (const k of ['id', 'fato', 'pergunta'] as const) {
      const chave = limpo(p[k])
      erro(`${k} repetido em ${visto[k].get(chave)}`, visto[k].has(chave))
      visto[k].set(chave, p.id)
    }
    erro('a pergunta não começa com maiúscula e termina com ?', !/^\p{Lu}.*\?$/u.test(p.pergunta))
    erro('pergunta com mais de 150 letras', p.pergunta.length > 150)
    erro('alternativa com mais de 60 letras', p.alternativas.some((a) => a.length > 60))
    erro('travessão no texto', [p.pergunta, p.explicacao, ...p.alternativas].some((s) => /[—–]/.test(s)))
    erro('explicação precisa ter 1 ou 2 frases, com ponto no fim', !/[.!?]”?$/.test(p.explicacao) || frases(p.explicacao) < 1 || frases(p.explicacao) > 2)
    erro('explicação com mais de 240 letras', p.explicacao.length > 240)

    const alt = p.alternativas.map(limpo)
    erro('precisa de 4 alternativas diferentes', alt.length !== 4 || new Set(alt).size !== 4 || alt.some((a) => !a))
    erro('a resposta precisa ser igual a uma, e só uma, alternativa', p.alternativas.filter((a) => a === p.resposta).length !== 1)
    const igual = MESMO.find((g) => g.filter((n) => alt.includes(limpo(n))).length > 1)
    erro(`duas alternativas são a mesma pessoa ou lugar: ${igual?.join(', ')}`, !!igual)
    erro('alternativa do tipo "todas as anteriores"', p.alternativas.some((a) => /\b(todas|nenhuma|ambas) (as|das|os|dos)\b/i.test(a)))

    const t = lerTrecho(p.referencia)
    if (!t || !t.vs.length || codigoTrecho(t) !== p.referencia) {
      erros.push({ id: p.id, motivo: `referência não existe ou está fora do padrão: ${p.referencia}` })
      continue
    }
    const versos = versosDoTrecho(capitulo(t.l, t.c), t)
    const texto = versos.map(textoDe).join(' ')
    erro('referência com mais de 12 versículos', t.vs.length > 12)
    erro('versículo sem texto', versos.some((v) => !textoDe(v)))
    erro(
      'trecho bloqueado para o quiz',
      bloqueios.some((b) => {
        const de = lerCodigo(b.ref)!
        return b.valeEm.includes('quiz') && de.l === t.l && de.c === t.c && t.vs.some((v) => v >= de.v && v <= (b.ate ?? de.v))
      }),
    )
    erro('a evidência não está, letra por letra, na referência', !texto.includes(p.evidencia))
    erro('evidência curta demais para provar algo', p.evidencia.length < 12)

    const tl = ` ${limpo(texto)} `
    const naRef = (s: string) => palavras(s).length > 0 && palavras(s).every((w) => tl.includes(` ${w} `))
    aviso('a resposta não aparece no texto da referência', !naRef(p.resposta))
    for (const a of p.alternativas) if (a !== p.resposta) aviso(`a alternativa errada "${a}" aparece no texto da referência`, naRef(a))
    aviso('a pergunta entrega a resposta', palavras(p.resposta).some((w) => palavras(p.pergunta).includes(w)))
    const outras = p.alternativas.filter((a) => a !== p.resposta).map((a) => a.length)
    aviso('a resposta certa é bem mais comprida que as outras', p.resposta.length > 12 && p.resposta.length > 1.5 * Math.max(...outras))
    for (const w of new Set([p.pergunta, ...p.alternativas].flatMap((s) => s.match(/(?<!^)(?<![.?!]\s)\p{Lu}\p{L}+/gu) ?? []))) aviso(`"${w}" não aparece na Nova Bíblia Viva`, !vocabulario().has(normalizar(w)))
  }

  lista.forEach((a, i) => {
    for (const b of lista.slice(i + 1)) {
      const s = semelhanca(a.pergunta, b.pergunta)
      if (s >= 0.72) avisos.push({ id: b.id, motivo: `pergunta parecida com ${a.id} (${s.toFixed(2)})` })
      if (a.referencia === b.referencia && limpo(a.resposta) === limpo(b.resposta)) avisos.push({ id: b.id, motivo: `mesma referência e mesma resposta de ${a.id}` })
    }
  })

  if (bancoInteiro) {
    for (const tema of TEMAS)
      NIVEIS.forEach((nivel: Nivel, i) => {
        const n = lista.filter((p) => p.tema === tema && p.nivel === nivel).length
        if (n !== TABELA[tema][i]) erros.push({ id: `${tema}/${nivel}`, motivo: `tem ${n}, precisa de ${TABELA[tema][i]}` })
      })
    const lugar = lista.map((p) => p.alternativas.indexOf(p.resposta))
    for (const i of [0, 1, 2, 3]) {
      const n = lugar.filter((x) => x === i).length
      if (Math.abs(n - lista.length / 4) >= 1) erros.push({ id: 'posição', motivo: `a certa está ${n} vezes no lugar ${i + 1}` })
    }
    if (lugar.some((x, i) => i > 2 && x === lugar[i - 1] && x === lugar[i - 2] && x === lugar[i - 3])) erros.push({ id: 'posição', motivo: 'a certa fica 4 vezes seguidas no mesmo lugar' })
  }
  return { erros, avisos }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const arquivo = process.argv[2] ?? 'conteudo/perguntas.json'
  const lista = JSON.parse(readFileSync(arquivo, 'utf8')) as Pergunta[]
  const { erros, avisos } = conferir(lista, !process.argv[2])
  for (const e of erros) console.log(`ERRO  ${e.id}: ${e.motivo}`)
  for (const a of avisos) console.log(`aviso ${a.id}: ${a.motivo}`)
  console.log(`${lista.length} perguntas, ${erros.length} erros, ${avisos.length} avisos`)
  process.exitCode = erros.length ? 1 : 0
}

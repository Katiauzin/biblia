/** Escolhe a ordem das sugestões do Guardar de cor e confere cada uma no texto. Uso: npx tsx scripts/montar-sugestoes-de-cor.ts */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { MAX_PALAVRAS } from '../src/nucleo/decor'
import { palavrasDe } from '../src/nucleo/jogos'
import { lerCodigo } from '../src/nucleo/referencia'
import { acharVerso, textoDe } from '../src/nucleo/texto'
import type { Livro } from '../src/nucleo/tipos'
import type { Unidade } from '../src/nucleo/trilha'
import { problemaNaRef, textoDaRef } from './conferir-jogos'

const ARQUIVO = 'src/conteudo/sugestoes-de-cor.json'
const MAX = 20

/** Escolhidas à mão, lendo cada uma sozinha. Seis por assunto. */
const ASSUNTOS: Record<string, string> = {
  confiança: 'PSA.23.1 PRO.3.5 JHN.10.11 HEB.13.8 PRO.16.9 ISA.40.8',
  amor: '1CO.13.4 JHN.15.13 1JN.4.8 1CO.16.14 JHN.15.9 1JN.3.18',
  descanso: 'MAT.11.28 PSA.4.8 NUM.6.26 PSA.34.18 LAM.3.26 JHN.14.18',
  palavras: 'PRO.15.1 ROM.12.21 MAT.5.9 LUK.6.37 EPH.4.3 PRO.12.25',
  alegria: 'PHP.4.4 LUK.2.14 PSA.118.24 PSA.126.5 1TH.5.18 PSA.103.2',
  coração: 'PSA.51.10 MAT.5.8 JER.17.14 PRO.4.23 PSA.90.12 1JN.1.9',
  coragem: 'EXO.14.14 PSA.46.1 PHP.4.13 NAM.1.7 JOL.2.21 PSA.121.2',
  companhia: 'PRO.17.17 ECC.4.9 GAL.6.2 ROM.12.15 PSA.133.1 HEB.13.2',
  oração: 'JAS.5.13 COL.4.2 ISA.55.6 1CH.16.11 ROM.12.12 JER.33.3',
  mundo: 'GEN.1.1 ECC.3.1 JOB.12.13 PSA.19.1 MAT.5.14 1TH.5.21',
}

/** Uma de cada assunto por vez, para seis seguidas nunca falarem da mesma coisa. */
export function montarSugestoes(): string[] {
  const filas = Object.values(ASSUNTOS).map((s) => s.split(' '))
  return filas[0].flatMap((_, i) => filas.map((f) => f[i]))
}

const ler = <T>(arquivo: string) => JSON.parse(readFileSync(arquivo, 'utf8')) as T
const noApp = new Set([
  ...ler<string[]>('conteudo/versiculos-do-dia.json'),
  ...ler<Unidade[]>('conteudo/trilha.json').flatMap((u) => u.licoes.map((l) => l.levar)),
  ...['embaralhados', 'lacunas'].flatMap((j) => ler<{ ref: string }[]>(`conteudo/jogos/${j}.json`).map((x) => x.ref)),
])
/** O mesmo versículo nas outras versões do app: a pessoa treina na que ela lê. */
const nasOutras = (ref: string) =>
  ['bpm', 'onbv'].map((v) => {
    const { l, c, v: n } = lerCodigo(ref)!
    const pasta = `public/biblia/${v}/${readdirSync(`public/biblia/${v}`)[0]}`
    const verso = acharVerso(ler<Livro>(`${pasta}/${l}.json`).capitulos[c - 1], n)
    return { v, n: verso && !verso.ate ? palavrasDe(textoDe(verso)).length : 0 }
  })

export function falhasDaSugestao(ref: string): string[] {
  const problema = problemaNaRef(ref, 1)
  if (problema) return [problema]
  const texto = textoDaRef(ref)
  const regras: [string, boolean][] = [
    [`tem mais de ${MAX} palavras`, palavrasDe(texto).length > MAX],
    ['o app ainda não usa este versículo', !noApp.has(ref)],
    ['começa no meio da conversa', !/^[“‘]?\p{Lu}/u.test(texto) || /^(E|Mas|Pois|Porque|Portanto|Porém|Então|Assim|Ora|Logo|Mesmo assim|Em vez disso)\b/.test(texto)],
    ['não termina a frase', !/[.!?][”’]*$/.test(texto)],
    ...nasOutras(ref).map(({ v, n }): [string, boolean] => [`na versão ${v} falta ou passa de ${MAX_PALAVRAS} palavras`, !n || n > MAX_PALAVRAS]),
  ]
  return regras.filter(([, ruim]) => ruim).map(([nome]) => nome)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const l = montarSugestoes()
  const ruins = l.flatMap((r) => falhasDaSugestao(r).map((f) => `${r}: ${f}`))
  if (ruins.length) throw new Error(ruins.join('\n'))
  writeFileSync(ARQUIVO, `${JSON.stringify(l, null, 2)}\n`)
  for (const r of l) console.log(r, textoDaRef(r))
  console.log(`${l.length} sugestões em ${ARQUIVO}`)
}

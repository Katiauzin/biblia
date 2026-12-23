/** Escolhe a ordem das sugestões do Guardar de cor e confere cada uma no texto. Uso: npx tsx scripts/montar-sugestoes-de-cor.ts */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { MAX_PALAVRAS } from '../src/nucleo/decor'
import { palavrasDe } from '../src/nucleo/jogos'
import { lerCodigo } from '../src/nucleo/referencia'
import { acharVerso, textoDe } from '../src/nucleo/texto'
import type { Livro } from '../src/nucleo/tipos'
import { problemaNaRef, textoDaRef } from './conferir-jogos'

const ARQUIVO = 'src/conteudo/sugestoes-de-cor.json'
const MAX = 20

/** Escolhidas à mão, lendo cada uma sozinha. Seis por assunto. */
const ASSUNTOS: Record<string, string> = {
  confiança: 'PSA.23.1 ISA.26.4 2SA.22.31 HEB.13.8 PRO.16.9 MRK.13.31',
  amor: 'PRO.10.12 JHN.15.12 1JN.4.11 JUD.1.2 HEB.13.1 1JN.3.18',
  descanso: 'ISA.32.17 PSA.62.1 ISA.26.12 PSA.34.18 LAM.3.26 JHN.14.18',
  palavras: 'PRO.15.1 ROM.12.21 MAT.5.9 LUK.6.31 EPH.4.3 PRO.12.25',
  alegria: 'PHP.4.4 LUK.2.14 PSA.118.24 PSA.126.5 PSA.103.2 2CO.9.15',
  coração: 'PSA.51.10 MAT.5.8 LUK.6.36 PRO.4.23 PRO.3.3 MAT.6.12',
  coragem: 'HEB.10.35 PSA.46.1 2SA.22.33 JER.32.27 2CO.4.16 PSA.121.2',
  companhia: '1TH.5.15 ECC.4.9 GAL.6.2 ROM.12.15 PSA.133.1 HEB.13.2',
  oração: 'MAT.6.10 COL.4.2 PSA.86.5 1CH.16.11 ROM.12.12 JER.29.13',
  mundo: 'GEN.1.1 GEN.8.22 JOB.33.4 PSA.19.1 ISA.12.5 REV.22.13',
}

/** Uma de cada assunto por vez, para seis seguidas nunca falarem da mesma coisa. */
export function montarSugestoes(): string[] {
  const filas = Object.values(ASSUNTOS).map((s) => s.split(' '))
  return filas[0].flatMap((_, i) => filas.map((f) => f[i]))
}

const ler = <T>(arquivo: string) => JSON.parse(readFileSync(arquivo, 'utf8')) as T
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

import dados from '../../../conteudo/jogos/palavras.json'
import aceitas from '@/conteudo/palavras-aceitas.json'
import { menosVistos, type Acaso } from '@/nucleo/acaso'
import { diaCorrido } from '@/nucleo/calendario'
import { naGrade, type PalavraDoDia } from '@/nucleo/jogos'
import { doDia, LETRAS } from '@/nucleo/palavra'
import { completa, type Rodada } from './guardada'

export const PALAVRAS = dados as PalavraDoDia[]
/** A lista do jogo entra de novo aqui: ela pode ter crescido depois de o arquivo ser gerado. */
const ACEITAS = new Set([...aceitas, ...PALAVRAS.map((x) => naGrade(x.palavra))])
export const conhecida = (palavra: string) => ACEITAS.has(palavra)

/** O nome da palavra entre as que a pessoa já viu. */
export const idDe = (palavra: string) => naGrade(palavra).toLowerCase()

const nova = (modo: Rodada['modo'], { palavra, ref }: PalavraDoDia, agora: Date): Rodada => ({ modo, em: agora.getTime(), palavra, ref, tentativas: [], letras: '', vista: false })

export const palavraDeHoje = (agora: Date) => nova('dia', doDia(PALAVRAS, diaCorrido(agora))[0], agora)

/** Uma palavra que a pessoa ainda não viu; com todas vistas, a que ela viu há mais tempo. As dos próximos dias ficam guardadas para eles. */
export function outraPalavra(vistos: ReadonlyMap<string, number>, agora = new Date(), acaso: Acaso = Math.random): Rodada {
  const guardadas = new Set(doDia(PALAVRAS, diaCorrido(agora), Math.min(30, Math.floor(PALAVRAS.length / 2))))
  const livres = PALAVRAS.filter((x) => !guardadas.has(x)).map((x) => ({ ...x, id: idDe(x.palavra) }))
  return nova('treino', menosVistos(livres, vistos, acaso)[0] ?? PALAVRAS[0], agora)
}

export const escrever = (r: Rodada, letra: string): Rodada => (completa(r) || r.letras.length >= LETRAS ? r : { ...r, letras: r.letras + letra })
export const apagar = (r: Rodada): Rodada => (r.letras ? { ...r, letras: r.letras.slice(0, -1) } : r)

/** Confere o que está escrito. Quando não dá para conferir, devolve o que dizer, e a tentativa não é gasta. */
export function tentar(r: Rodada): Rodada | string {
  if (completa(r)) return r
  if (r.letras.length < LETRAS) return 'Escreva uma palavra de 5 letras.'
  if (r.tentativas.includes(r.letras)) return 'Essa você já tentou.'
  if (!conhecida(r.letras)) return 'Essa palavra não está na lista.'
  return { ...r, tentativas: [...r.tentativas, r.letras], letras: '' }
}

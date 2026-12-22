import { TRADUCAO } from '@/dados/biblia'
import { infoLivro } from '@/nucleo/livros'
import type { Hoje, IdPlano, Plano } from '@/nucleo/planos'
import { enderecoLeitura } from '@/nucleo/referencia'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import type { CorDoCampo } from '../jogo/Campo'
import { conta } from '../voce/contas'

export const FICHAS: Record<IdPlano, { nome: string; sobre: string; cor: CorDoCampo; fios: readonly string[] }> = {
  ano: { nome: 'Bíblia em 1 ano', sobre: 'Os 66 livros desta edição, de Gênesis a Apocalipse.', cor: 'pau', fios: ['var(--acafrao)', 'var(--pau)', 'var(--urucum)', 'var(--jenipapo)', 'var(--acafrao)', 'var(--pau)', 'var(--urucum)'] },
  nt90: { nome: 'Novo Testamento em 90 dias', sobre: 'Os 27 livros, de Mateus a Apocalipse.', cor: 'anil', fios: ['var(--acafrao)', 'var(--anil)', 'var(--jenipapo)', 'var(--anil)', 'var(--urucum)', 'var(--anil)', 'var(--acafrao)', 'var(--anil)'] },
  salmos30: { nome: 'Salmos e Provérbios em 30 dias', sobre: 'Alguns salmos e um capítulo de Provérbios por dia.', cor: 'mate', fios: ['var(--acafrao)', 'var(--mate)', 'var(--urucum)', 'var(--mate)', 'var(--jenipapo)'] },
}

/** As listras do tecido de cada plano. No de 1 ano, cada uma é um livro, no tamanho real. Nos outros, um dia, pelo tempo de leitura. */
export function listras({ id, dias }: Plano): { peso: number; ts: string[] }[] {
  if (id !== 'ano') return dias.map((d) => ({ peso: d.m, ts: d.t }))
  const ts = dias.flatMap((d) => d.t)
  return TRADUCAO.livros.map((l) => ({ peso: l.letras, ts: ts.filter((t) => t.startsWith(l.id)) }))
}

export const minutosPorDia = (p: Plano) => Math.round(p.dias.reduce((s, d) => s + d.m, 0) / p.dias.length)

/** "10 minutos", "2 horas e 30 minutos". */
export const minutos = (n: number) => [conta(Math.floor(n / 60), 'hora', 'horas'), conta(n % 60, 'minuto', 'minutos')].filter(Boolean).join(' e ')

/** O dia corrido por extenso. O ano só aparece quando a data está longe e poderia confundir. */
export const porExtenso = (dia: number, comAno: boolean) =>
  new Date(dia * 86_400_000).toLocaleDateString('pt-BR', { timeZone: 'UTC', day: 'numeric', month: 'long', ...(comAno && { year: 'numeric' }) }).replace(/^1 de/, '1º de')
export const ate = (dia: number, hoje: number) => (dia === hoje ? 'hoje' : porExtenso(dia, dia - hoje > 300))

const lista = new Intl.ListFormat('pt-BR')
/** "Mateus 5 e 6", "Salmos 1 a 8 e Provérbios 1". */
export function quais(ts: readonly string[]): string {
  const partes: { l: string; de: number; ate: number; t: string }[] = []
  for (const t of ts) {
    const { l, c, vs } = lerTrecho(t)!
    const antes = partes.at(-1)
    if (antes && !vs.length && !lerTrecho(antes.t)!.vs.length && antes.l === l && antes.ate === c - 1) antes.ate = c
    else partes.push({ l, de: c, ate: c, t })
  }
  return lista.format(partes.map(({ l, de, ate, t }) => (de === ate ? nomeTrecho(lerTrecho(t)!) : `${infoLivro(l)!.nome} ${de} ${ate === de + 1 ? 'e' : 'a'} ${ate}`)))
}

/** A leitura no começo do trecho, com o caminho de volta para o plano. O capítulo inteiro abre no alto, sem versículo marcado. */
export function enderecoDoTrecho(t: string): string {
  const { l, c, vs } = lerTrecho(t)!
  return enderecoLeitura({ l, c, v: vs[0], de: 'planos' })
}
export const nomeDoTrecho = (t: string) => nomeTrecho(lerTrecho(t)!)
/** O último dia pode chegar com trechos ainda em "Ler depois". */
export const chegou = (h: Hoje) => (h.lidos === h.total ? 'Plano completo' : 'Você chegou ao último dia')

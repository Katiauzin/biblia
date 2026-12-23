import { useMemo, useSyncExternalStore } from 'react'
import PLANOS from '@/conteudo/planos.json' with { type: 'json' }
import { diaCorrido } from '@/nucleo/calendario'
import { JOGOS, type DiaAtivo, type Jogo, type Leitura, type LidoNoPlano, type Partida, type Resposta } from '@/nucleo/guardados'
import { diasCompletos } from '@/nucleo/missoes'
import { conquistadas, livrosLidos, MEDALHAS, PONTOS_CAPITULO, type Feitos, type Medalha } from '@/nucleo/progresso'
import { sequencia } from '@/nucleo/sequencia'
import { PONTOS_DE_REFAZER } from '@/nucleo/trilha'
import { banco, insistir } from './banco'
import { TRADUCAO } from './biblia'
import { useConsulta } from './consulta'

/** O que o progresso olha, de tudo o que a pessoa guardou. */
export interface Base {
  leituras: Leitura[]
  respostas: Resposta[]
  partidas: Partida[]
  dias: DiaAtivo[]
  notas: { length: number }
  lidosNoPlano: LidoNoPlano[]
}

const TOTAIS = new Map(TRADUCAO.livros.map((l) => [l.id, l.versiculos.length]))

const doDesafio = (p: Partida) => p.jogo === 'quiz' && p.modo === 'dia'

/** O que só vale uma vez: o desafio e a palavra do dia, cada missão de um dia e a primeira vez de cada lição. */
const umaVez = (p: Partida): string | null => (p.modo === 'dia' && (p.jogo === 'quiz' || p.jogo === 'palavra') ? `${p.jogo}/${p.dia}` : p.jogo === 'missao' ? `missao/${p.dia}/${p.modo}` : p.jogo === 'licao' ? `licao/${p.modo}` : null)

/** Quem fez o mesmo desafio em dois aparelhos e juntou os dois fica com o primeiro, que é o que a tela mostra. Uma lição feita de novo vale como refeita. */
export function pontosDe({ leituras, partidas }: Pick<Base, 'leituras' | 'partidas'>): number {
  const vale = new Map<string, Partida>()
  for (const p of partidas) {
    const k = umaVez(p)
    if (k && p.em < (vale.get(k)?.em ?? Infinity)) vale.set(k, p)
  }
  const pontos = (p: Partida) => {
    const k = umaVez(p)
    return !k || vale.get(k) === p ? p.pontos : p.jogo === 'licao' ? Math.min(p.pontos, PONTOS_DE_REFAZER) : 0
  }
  return partidas.reduce((n, p) => n + pontos(p), leituras.length * PONTOS_CAPITULO)
}

/** Planos com todos os trechos lidos. O que ficou para ler depois não conta. */
export function planosLidos(lidos: readonly LidoNoPlano[]): number {
  if (!lidos.length) return 0
  const tem = new Set(lidos.map((x) => `${x.plano}/${x.t}`))
  return PLANOS.filter((p) => p.dias.every((d) => d.t.every((t) => tem.has(`${p.id}/${t}`)))).length
}

export function feitosDe(g: Base, hoje: number): Feitos {
  const { total, maior } = sequencia(
    g.dias.map((d) => d.dia),
    hoje,
  )
  return {
    capitulos: g.leituras.length,
    livros: livrosLidos(
      g.leituras.map((x) => x.cap),
      TOTAIS,
    ),
    dias: total,
    maiorSequencia: maior,
    certas: g.respostas.filter((r) => r.certa).length,
    perguntas: new Set(g.respostas.map((r) => r.id)).size,
    desafios: new Set(g.partidas.filter(doDesafio).map((p) => p.dia)).size,
    jogos: new Set(g.partidas.map((p) => p.jogo).filter((j) => JOGOS.includes(j as Jogo))).size,
    licoes: new Set(g.partidas.flatMap((p) => (p.jogo === 'licao' && !p.modo?.startsWith('revisao-') ? [p.modo] : []))).size,
    missoes: diasCompletos(g.partidas),
    salas: g.partidas.filter((p) => p.jogo === 'sala').length,
    palavras: new Set(g.partidas.flatMap((p) => (p.jogo === 'palavra' && p.certas ? [p.dia] : []))).size,
    comPoucasDicas: g.partidas.reduce((n, p) => n + (p.poucasDicas ?? 0), 0),
    planos: planosLidos(g.lidosNoPlano),
    anotacoes: g.notas.length,
  }
}

/** Os pontos de agora, e de novo a cada mudança. Sem valor enquanto lê, e nulo se o aparelho não deixou ler. */
export const usePontos = (): number | null | undefined =>
  useConsulta<number | null, null>(
    () =>
      insistir(() => Promise.all([banco.leituras.toArray(), banco.partidas.toArray()])).then(
        ([leituras, partidas]) => pontosDe({ leituras, partidas }),
        () => null,
      ),
    [],
    null,
  )

/** Os feitos de agora, direto do aparelho. */
export const lerFeitos = (hoje = diaCorrido(new Date())) =>
  insistir(() =>
    banco.transaction('r', [banco.leituras, banco.respostas, banco.partidas, banco.dias, banco.notas, banco.lidosNoPlano], async () => {
      const [leituras, respostas, partidas, dias, notas, lidosNoPlano] = await Promise.all([
        banco.leituras.toArray(),
        banco.respostas.toArray(),
        banco.partidas.toArray(),
        banco.dias.toArray(),
        banco.notas.count(),
        banco.lidosNoPlano.toArray(),
      ])
      return feitosDe({ leituras, respostas, partidas, dias, notas: { length: notas }, lidosNoPlano }, hoje)
    }),
  )

const semNada = (f: Feitos) => Object.values(f).every((x) => (typeof x === 'number' ? !x : !x.length))

/** As medalhas da pessoa, na ordem da lista. Uma já anunciada continua com ela, mesmo que apague uma anotação depois. */
export function ganhas(f: Feitos, anunciadas: readonly string[]): string[] {
  if (semNada(f)) return []
  const tem = new Set([...conquistadas(f), ...anunciadas])
  return MEDALHAS.filter((m) => tem.has(m.id)).map((m) => m.id)
}

/** As que faltam, da mais perto para a mais longe. No empate, primeiro a que pede menos. */
export const proximas = (f: Feitos, tem: readonly string[], n: number): Medalha[] =>
  MEDALHAS.filter((m) => !tem.includes(m.id))
    .map((m) => {
      const [feito, meta] = m.conta(f)
      return { m, falta: (meta - feito) * (m.peso ?? 1) }
    })
    .sort((a, b) => a.falta - b.falta)
    .slice(0, n)
    .map((x) => x.m)

const CHAVE = 'graoagrao.medalhas'
const ouvintes = new Set<() => void>()
const separar = (s: string) => s.split(',').filter(Boolean)
const lerAnunciadas = () => {
  try {
    return localStorage.getItem(CHAVE) ?? ''
  } catch {
    return ''
  }
}

/** Falso quando o aparelho não deixou guardar. */
function gravarAnunciadas(s: string): boolean {
  try {
    if (s) localStorage.setItem(CHAVE, s)
    else localStorage.removeItem(CHAVE)
  } catch {
    return false
  }
  ouvintes.forEach((o) => o())
  return true
}
/** Para o backup. */
export const medalhasGuardadas = () => separar(lerAnunciadas())
export const guardarMedalhas = (ids: readonly string[]) => void gravarAnunciadas([...new Set(ids)].join())

/** As medalhas já anunciadas neste aparelho. */
export function useAnunciadas(): string[] {
  const s = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    lerAnunciadas,
    () => '',
  )
  return useMemo(() => separar(s), [s])
}

/** As desta visita, para que apagar tudo e desfazer não repita os avisos. */
const nestaVisita = new Set<string>()

/** As medalhas que a pessoa acabou de ganhar. Já ficam guardadas como anunciadas: cada uma aparece aqui uma vez só. */
export function medalhasNovas(f: Feitos): string[] {
  const antes = lerAnunciadas()
  separar(antes).forEach((id) => nestaVisita.add(id))
  const tem = ganhas(f, separar(antes))
  const novas = tem.filter((id) => !nestaVisita.has(id))
  const agora = tem.join()
  // Sem onde guardar, o aviso se repetiria a cada vez que o app abrisse.
  if (agora === antes || !gravarAnunciadas(agora)) return []
  novas.forEach((id) => nestaVisita.add(id))
  return novas
}

export interface DiaDaSemana {
  nome: string
  curto: string
  /** `foi`: teve leitura ou jogo. `fio`: passou sem. `agora`: é hoje, e ainda dá tempo. `vem`: ainda vai chegar. */
  como: 'foi' | 'fio' | 'agora' | 'vem'
  hoje: boolean
}
const NOMES = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo']
const JA = 'Hoje já virou tecido.'
const AINDA = 'Um capítulo, uma lição ou um jogo já conta para hoje.'

/** A semana de segunda a domingo, e uma frase que nunca cobra. */
export function semana(dias: Iterable<number>, agora: Date): { titulo: string; apoio: string; dias: DiaDaSemana[] } {
  const hoje = diaCorrido(agora)
  const ativos = new Set(dias)
  const s = sequencia(ativos, hoje)
  // O dia corrido zero, 1º de janeiro de 1970, foi uma quinta-feira.
  const segunda = hoje - ((hoje + 3) % 7)
  const [titulo, apoio] = !s.total
    ? ['Sua semana', 'Um capítulo ou um jogo já vira tecido.']
    : s.hoje && s.total === 1
      ? ['Seu primeiro dia', JA]
      : s.voltou || (s.hoje && s.atual === 1)
        ? ['Que bom ver você de novo', s.hoje ? JA : AINDA]
        : s.atual === 1
          ? ['Vamos continuar?', AINDA]
          : [`Sequência de ${s.atual.toLocaleString('pt-BR')} dias`, !s.hoje ? AINDA : s.atual > 2 && s.atual === s.maior ? 'É a sua maior até aqui.' : JA]
  return {
    titulo,
    apoio,
    dias: NOMES.map((nome, i) => {
      const d = segunda + i
      return { nome, curto: d === hoje ? 'hoje' : nome.slice(0, 3), como: ativos.has(d) && d <= hoje ? 'foi' : d < hoje ? 'fio' : d > hoje ? 'vem' : 'agora', hoje: d === hoje }
    }),
  }
}

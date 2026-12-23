import type { CSSProperties, ReactNode } from 'react'
import { banco, insistir } from '@/dados/banco'
import { useConsulta } from '@/dados/consulta'
import { hojeNoPlano, usarPlano, usePlanos, type Andamento } from '@/dados/planos'
import { useQuantosRever } from '@/dados/rever'
import { revisaoQueFalta, tituloDe, pontoDe, UNIDADES, useLicoes, useNoMeio } from '@/dados/trilha'
import { diaCorrido } from '@/nucleo/calendario'
import type { Jogo } from '@/nucleo/guardados'
import { feitasNoDia, type Missao } from '@/nucleo/missoes'
import type { Hoje } from '@/nucleo/planos'
import { enderecoLeitura, formatar } from '@/nucleo/referencia'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { feitasNaTrilha, proximaLicao } from '@/nucleo/trilha'
import { JOGOS, type CorDoJogo } from '../jogar/lista'
import { pedirCortina } from '../jogo/Cortina'
import { Faixa } from '../planos/Faixa'
import { enderecoDoTrecho, nomeDoTrecho, quais } from '../planos/fichas'
import { desafioNaAba } from '../quiz/aba'
import { Tecido } from '../Tecido'
import { coresDe } from '../trilha/tema'
import { Mapa } from './Mapa'
import { emAndamento, type Retomada } from './retomar'

/** Uma linha de "Para hoje": aonde o toque leva e, quando é a vez dela, o que mostra aberta. */
export interface Linha {
  id: Missao | 'rever'
  nome: string
  /** A frase curta da linha fechada. */
  onde: string
  href: string
  aoIr?: () => void
  feita?: 'Feito' | 'Feita'
  aberta?: {
    titulo: string
    frase: string
    botao: string
    /** `--k` é o pano, `--sobre-k` é a letra e `--x`, o que já foi feito na faixa. */
    cores: CSSProperties
    faixa?: ReactNode
    /** Os outros livros em que a pessoa parou. */
    tambem?: Retomada[]
  }
}

const CLARAS: readonly CorDoJogo[] = ['acafrao', 'urucum', 'algodao']
const tinta = (k: CorDoJogo, x: CorDoJogo = k) => ({ '--k': `var(--${k})`, '--x': `var(--${x})`, '--sobre-k': CLARAS.includes(k) ? 'var(--jenipapo)' : '#fff' }) as CSSProperties

const COMO: Record<Jogo, string> = {
  quem: 'Descubra o personagem pelas dicas',
  disse: 'Descubra de quem é cada fala',
  quiz: 'Perguntas no nível que você escolher',
  vf: 'Leia a frase e diga se é verdadeira',
  embaralhado: 'Ponha as partes do versículo na ordem',
  lacuna: 'Ache a palavra que falta',
  palavra: 'Descubra a palavra de hoje',
  caca: 'Ache as palavras escondidas nas letras',
  cruzada: 'Preencha as palavras pelas pistas',
  grupos: 'Junte o que combina, de quatro em quatro',
  livros: 'Ponha os livros da Bíblia na ordem',
  memoria: 'Vire as cartas e ache os pares',
  linha: 'Ponha os acontecimentos na ordem',
}

const DE_LER = tinta('anil', 'acafrao')
const noLugar = (r: Retomada) => `Continuar ${r.l === 'PSA' ? 'no' : 'em'} ${formatar({ l: r.l, c: r.c })}`

// Com a leitura do dia já feita, a linha diz o que vem depois. Só o nome do capítulo, ao lado de "Feito", diria que ele foi lido.
function doPlano(a: Andamento, h: Hoje, [parou]: Retomada[], feita: boolean): Omit<Linha, 'id' | 'nome'> {
  const [t] = h.faltam
  const outra = parou && !h.trechos.some((x) => x === `${parou.l}.${parou.c}` || x.startsWith(`${parou.l}.${parou.c}.`))
  return {
    onde: `${feita ? 'Próximo: ' : ''}${nomeDoTrecho(t)}, do seu plano`,
    href: enderecoDoTrecho(t),
    aoIr: () => usarPlano(a.plano.id),
    aberta: { titulo: quais(h.faltam), frase: `Do seu plano: dia ${h.dia} de ${a.plano.dias.length}`, botao: `Ler ${nomeDoTrecho(t)}`, cores: DE_LER, faixa: <Faixa plano={a.plano} lidos={a.lidos} faltam={h.faltam} />, tambem: outra ? [parou] : [] },
  }
}

function deOndeParou([r, ...outros]: Retomada[], feita: boolean): Omit<Linha, 'id' | 'nome'> {
  if (!r) return { onde: feita ? 'Escolher um livro' : 'Escolha um livro para começar', href: '/biblia', aberta: { titulo: 'Ler a Bíblia', frase: 'Escolha um livro para começar', botao: 'Ver os livros', cores: DE_LER } }
  if (r.lido?.l === r.l && r.lido.c === r.c)
    return { onde: feita ? 'Escolher outro livro' : 'Escolha outro livro', href: '/biblia', aberta: { titulo: `Você terminou ${formatar({ l: r.l })}`, frase: 'Que livro vem agora?', botao: 'Escolher outro livro', cores: DE_LER, tambem: outros } }
  return {
    onde: feita && r.lido ? `Próximo: ${formatar({ l: r.l, c: r.c })}` : noLugar(r),
    href: enderecoLeitura(r),
    aberta: { titulo: noLugar(r), frase: r.lido ? `${formatar(r.lido)} já está lido` : `Você parou no versículo ${r.v}`, botao: 'Continuar lendo', cores: DE_LER, faixa: <Mapa r={r} />, tambem: outros },
  }
}

/** A lição de agora, a revisão que falta ou, com tudo feito, a Trilha. */
function useLicao(feita: boolean): Linha | undefined {
  const partidas = useLicoes()
  const noMeio = useNoMeio()
  if (!partidas) return undefined
  const feitas = feitasNaTrilha(partidas)
  const p = pontoDe(proximaLicao(UNIDADES, partidas)?.licao.id) ?? revisaoQueFalta(feitas)
  const cores = { ...coresDe(p?.parte ?? UNIDADES.length - 1), '--x': 'var(--f1)' } as CSSProperties
  const linha = { id: 'licao' as const, nome: 'Lição', ...(feita && { feita: 'Feita' as const }) }
  if (!p) return { ...linha, onde: 'Refazer a que quiser', href: '/trilha', aberta: { titulo: 'Você fez a Trilha inteira', frase: 'Dá para refazer qualquer lição', botao: 'Ver a Trilha', cores } }
  const titulo = tituloDe(p)
  const meio = noMeio.has(p.id)
  return {
    ...linha,
    // Depois de uma lição feita, só o nome pareceria o da que a pessoa acabou de fazer.
    onde: meio ? `Continuar: ${titulo}` : feita ? `Próxima: ${titulo}` : titulo,
    href: `/licao?l=${p.id}`,
    aoIr: pedirCortina,
    aberta: {
      titulo,
      frase: p.licao ? `Parte ${p.parte + 1}, lição ${p.i + 1}: ${nomeTrecho(lerTrecho(p.licao.ref)!)}` : 'Exercícios das lições que você já fez',
      botao: meio ? 'Continuar a lição' : p.licao ? 'Começar a lição' : 'Começar a revisão',
      cores,
      faixa: <Tecido pesos={p.unidade.licoes.map(() => 1)} cores={(i) => (feitas.has(p.unidade.licoes[i].id) ? 'var(--x)' : i === p.i ? 'var(--sobre-k)' : 'var(--falta)')} altura={18} vao={3} />,
    },
  }
}

function jogar(dia: number, feita: boolean): Linha {
  const linha = { id: 'jogar' as const, nome: 'Jogar', aoIr: pedirCortina, ...(feita && { feita: 'Feito' as const }) }
  if (desafioNaAba(dia))
    return { ...linha, onde: 'Continuar o Desafio do dia', href: '/quiz?modo=dia', aberta: { titulo: 'Desafio do dia', frase: 'Você parou no meio dele', botao: 'Continuar o desafio', cores: tinta('acafrao') } }
  const j = JOGOS[dia % JOGOS.length]
  // O jogo de hoje pode ser o que a pessoa acabou de jogar.
  if (feita) return { ...linha, onde: 'Escolher outro jogo', href: '/jogar', aoIr: undefined }
  return { ...linha, onde: j.nome, href: j.href, aberta: { titulo: j.nome, frase: COMO[j.id], botao: 'Jogar', cores: tinta(j.cor) } }
}

/** As missões já feitas no dia. Sem valor enquanto lê o aparelho. */
export function useFeitas(dia: number | null): Missao[] | undefined {
  const partidas = useConsulta(async () => (dia === null ? undefined : insistir(() => banco.partidas.where('[jogo+dia]').equals(['missao', dia]).toArray()).catch(() => [])), [dia], [])
  return partidas && dia !== null ? feitasNoDia(partidas, dia) : undefined
}

/** Ler, Lição, Jogar e, quando há, Rever, nessa ordem. Sem valor enquanto lê o aparelho. */
export function useLinhas(hoje: Date | null, feitas: readonly Missao[] = []): Linha[] | undefined {
  const dia = hoje && diaCorrido(hoje)
  const planos = usePlanos()
  const parou = useConsulta(emAndamento, [], [])
  const licao = useLicao(feitas.includes('licao'))
  const rever = useQuantosRever(dia)
  if (dia === null || !planos || !parou || !licao || rever === undefined) return undefined

  const plano = planos.ativos.map((a) => ({ a, h: hojeNoPlano(a, dia) })).find((x) => x.h.faltam.length)
  const lida = feitas.includes('ler')
  const ler = plano ? doPlano(plano.a, plano.h, parou, lida) : deOndeParou(parou, lida)
  return [
    { id: 'ler', nome: 'Ler', ...ler, ...(lida && { feita: 'Feito' }) },
    licao,
    jogar(dia, feitas.includes('jogar')),
    ...(rever ? [{ id: 'rever' as const, nome: 'Rever', onde: rever === 1 ? '1 coisa que você já viu' : `${rever} coisas que você já viu`, href: '/rever' }] : []),
  ]
}

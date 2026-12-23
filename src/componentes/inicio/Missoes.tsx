'use client'
import Link from 'next/link'
import { useRef, type CSSProperties } from 'react'
import { banco, insistir } from '@/dados/banco'
import { useConsulta } from '@/dados/consulta'
import { hojeNoPlano, usarPlano, usePlanos } from '@/dados/planos'
import { revisaoQueFalta, UNIDADES, useLicoes } from '@/dados/trilha'
import { diaCorrido } from '@/nucleo/calendario'
import { feitasNoDia, MISSOES, NOME_DA_MISSAO, PONTOS_DA_MISSAO, PONTOS_DAS_TRES, type Missao } from '@/nucleo/missoes'
import { enderecoLeitura, formatar } from '@/nucleo/referencia'
import { feitasNaTrilha, proximaLicao } from '@/nucleo/trilha'
import { Icone } from '../Icone'
import { JOGOS } from '../jogar/lista'
import { pedirCortina } from '../jogo/Cortina'
import { enderecoDoTrecho, nomeDoTrecho } from '../planos/fichas'
import { useSecao } from '../useSecao'
import css from './Missoes.module.css'
import { emAndamento } from './retomar'

interface Convite {
  href: string
  /** Aonde o toque leva: o capítulo, a lição ou o jogo. */
  onde: string
  aoIr?: () => void
}
const CORES: Record<Missao, [pano: string, listra: string]> = { ler: ['anil', 'acafrao'], licao: ['acafrao', 'pau'], jogar: ['urucum', 'mate'] }

/** Cada missão leva direto ao lugar dela. Sem valor enquanto lê o aparelho. */
function useConvites(dia: number | null): Record<Missao, Convite> | undefined {
  const planos = usePlanos()
  const parou = useConsulta(emAndamento, [], [])
  const licoes = useLicoes()
  if (dia === null || !planos || !parou || !licoes) return undefined

  const doPlano = planos.ativos.map((a) => ({ id: a.plano.id, falta: hojeNoPlano(a, dia).faltam[0] })).find((x) => x.falta)
  const [onde] = parou
  const licao = proximaLicao(UNIDADES, licoes)?.licao
  const revisao = licao ? undefined : revisaoQueFalta(feitasNaTrilha(licoes))
  const jogo = JOGOS[dia % JOGOS.length]
  return {
    ler: doPlano
      ? { href: enderecoDoTrecho(doPlano.falta), onde: `${nomeDoTrecho(doPlano.falta)}, do seu plano`, aoIr: () => usarPlano(doPlano.id) }
      : onde
        ? { href: enderecoLeitura(onde), onde: formatar({ l: onde.l, c: onde.c }) }
        : { href: '/biblia', onde: 'Escolha um livro' },
    licao: licao ? { href: `/licao?l=${licao.id}`, onde: licao.titulo, aoIr: pedirCortina } : revisao ? { href: `/licao?l=${revisao.id}`, onde: `Revisão: ${revisao.unidade.titulo}`, aoIr: pedirCortina } : { href: '/trilha', onde: 'Refaça a que quiser' },
    jogar: { href: jogo.href, onde: jogo.nome, aoIr: pedirCortina },
  }
}

/** Três convites por dia, no Início. Os três juntos fazem um pano. Nenhum cobra: amanhã há outros. */
export function Missoes({ hoje }: { hoje: Date | null }) {
  const dia = hoje && diaCorrido(hoje)
  const partidas = useConsulta(async () => (dia === null ? undefined : insistir(() => banco.partidas.where('[jogo+dia]').equals(['missao', dia]).toArray()).catch(() => [])), [dia], [])
  const convites = useConvites(dia)
  const pronto = Boolean(partidas && convites)
  const feitas = partidas && dia !== null ? feitasNoDia(partidas, dia) : []
  const todas = feitas.length === MISSOES.length
  const secao = useRef<HTMLElement>(null)
  // Quem vem de "Como ganhar pontos" chega direto aqui.
  useSecao('missoes', secao, pronto)
  return (
    <section ref={secao} id="missoes" className={css.missoes} data-pronto={pronto} data-todas={todas} aria-labelledby="titulo-missoes">
      <h2 id="titulo-missoes">Missões do dia</h2>
      <p>{todas ? `Mais ${PONTOS_DAS_TRES} pontos. Amanhã há outras três.` : `Quem faz as três ganha mais ${PONTOS_DAS_TRES} pontos.`}</p>
      <ul>
        {MISSOES.map((m, i) => {
          const c = convites?.[m]
          const feita = feitas.includes(m)
          return (
            <li key={m} data-feita={feita} style={{ '--k': `var(--${CORES[m][0]})`, '--x': `var(--${CORES[m][1]})`, '--i': i } as CSSProperties}>
              <i aria-hidden="true" />
              <Link href={c?.href ?? '/'} onClick={c?.aoIr}>
                <span>
                  <b>{NOME_DA_MISSAO[m]}</b>
                  {/* Feita, a linha já mostraria o próximo, como se fosse o que a pessoa acabou de fazer. */}
                  {!feita && <span className="sub">{c?.onde}</span>}
                </span>
                {feita ? (
                  <span className={css.feita}>
                    <Icone nome="certo" tamanho={18} traco={3.2} />
                    Feita
                  </span>
                ) : (
                  <span className={css.vale}>{PONTOS_DA_MISSAO} pontos</span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

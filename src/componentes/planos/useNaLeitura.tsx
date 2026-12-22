import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { hojeNoPlano, lerNosPlanos, parteDoPlano, planoEmUso, trechosDo, usarPlano, usePlanos, type Desfazer } from '@/dados/planos'
import { diaCorrido } from '@/nucleo/calendario'
import { enderecoLeitura } from '@/nucleo/referencia'
import { lerTrecho } from '@/nucleo/trecho'
import { avisar } from '../Avisos'
import type { Passagem } from '../EscolherPassagem'
import { Icone } from '../Icone'
import { useAgora } from '../inicio/useAgora'
import { Fio } from '../jogo/Fio'
import { useDeOnde } from '../leitura/VoltarAoJogo'
import { voltarAtras } from '../voltarAtras'
import { chegou, FICHAS, nomeDoTrecho } from './fichas'
import css from './NaLeitura.module.css'

/**
 * O que os planos têm a ver com o capítulo aberto. `marcar` conta o capítulo nos planos em andamento, e `desfazer` volta só o que ele marcou.
 * Para quem veio do plano, traz também o quadro do fim do capítulo e o trecho que vem a seguir.
 */
export function useNaLeitura(l: string, c: number) {
  const veio = useDeOnde() === 'planos'
  const v = parseInt(useSearchParams().get('v') ?? '')
  /** A parte do capítulo que a pessoa abriu pelo plano, como Salmo 119:89-176. */
  const [parte] = useState(() => (veio ? parteDoPlano(l, c, v) : undefined))
  /** Quem começou no versículo 1 e chegou ao fim leu o capítulo inteiro. */
  const doMeio = parte && lerTrecho(parte)!.vs[0] > 1 ? parte : undefined
  const gesto = useRef<Promise<Desfazer | null>>(undefined)
  const [marcou, setMarcou] = useState(false)

  const marcar = useCallback(async () => {
    gesto.current = lerNosPlanos(l, c, doMeio)
    setMarcou(Boolean(await gesto.current))
  }, [l, c, doMeio])
  const desfazer = async () => {
    const antes = await gesto.current
    if (antes && !(await antes())) return false
    gesto.current = undefined
    setMarcou(false)
    return true
  }

  // A primeira parte termina no meio do capítulo, longe do sinal de lido: quem chega ao versículo seguinte já leu a parte.
  useEffect(() => {
    const seguinte = parte && document.querySelector(`[data-v="${lerTrecho(parte)!.vs.at(-1)! + 1}"]`)
    if (!seguinte) return
    let espera: ReturnType<typeof setTimeout>
    const vigia = new IntersectionObserver(([e]) => {
      clearTimeout(espera)
      if (!e.isIntersecting) return
      espera = setTimeout(async () => {
        if (document.visibilityState === 'hidden') return
        vigia.disconnect()
        const voltar = await lerNosPlanos(l, c, parte)
        if (voltar) avisar(`${nomeDoTrecho(parte)} marcado no plano`, { rotulo: 'Desfazer', fazer: () => void voltarAtras(voltar) })
      }, 2000)
    })
    vigia.observe(seguinte)
    return () => {
      clearTimeout(espera)
      vigia.disconnect()
    }
  }, [l, c, parte])

  const meus = usePlanos()
  const agora = useAgora()
  const daqui = (t: string) => (doMeio ? t === doMeio : t === `${l}.${c}` || t.startsWith(`${l}.${c}.`))
  const a = veio && meus ? planoEmUso(meus.ativos.filter((x) => trechosDo(x.plano).some(daqui))) : undefined
  const h = a && agora && hojeNoPlano(a, diaCorrido(agora))
  // Quem está adiantando segue no dia de amanhã. Fora isso, a próxima é só do que falta hoje.
  const dia = h && (h.feito ? a.plano.dias.find((d) => d.t.includes(h.adiante[0]) && d.t.some(daqui))?.t : h.trechos)
  const faltam = (h && dia && (h.feito ? h.adiante : h.faltam).filter((t) => !daqui(t))) || []
  const t = faltam.find((x) => dia!.indexOf(x) > dia!.findIndex(daqui)) ?? faltam[0]
  const trecho = t ? lerTrecho(t)! : undefined
  const proxima: Passagem | undefined = trecho && { l: trecho.l, c: trecho.c, v: trecho.vs[0], ate: trecho.vs.at(-1) }

  const quadro = (aoIr: (p: Passagem) => void) =>
    a &&
    h && (
      <section className={css.quadro} style={{ '--b': `var(--${FICHAS[a.plano.id].cor})` } as React.CSSProperties} aria-label="Plano de leitura">
        <div className={css.hoje} aria-hidden="true">
          {h.trechos.map((x) => (
            <i key={x} data-lido={a.lidos.has(x)} />
          ))}
        </div>
        <p>{FICHAS[a.plano.id].nome}</p>
        <p className={css.estado} role="status">
          {h.feito && <Icone nome="certo" tamanho={24} traco={3.2} />}
          {h.terminou ? chegou(h) : h.feito ? 'Leitura de hoje feita' : `${h.trechos.length - h.faltam.length} de ${h.trechos.length} lidos hoje`}
        </p>
        {proxima && (
          <a
            href={enderecoLeitura({ ...proxima, de: 'planos' })}
            onClick={(e) => {
              usarPlano(a.plano.id)
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
              e.preventDefault()
              aoIr(proxima)
            }}
          >
            <small>Próxima leitura do plano</small> {nomeDoTrecho(t!)}
          </a>
        )}
        {h.feito && <Fio />}
      </section>
    )

  return { marcar, desfazer, marcou: marcou && !veio, proxima, quadro }
}

'use client'
import { TOTAL_LICOES, UNIDADES, useLicoes, useNoMeio } from '@/dados/trilha'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { feitasNaTrilha, proximaLicao } from '@/nucleo/trilha'
import { Botao } from '../Botao'
import { pedirCortina } from '../jogo/Cortina'
import css from './CartaoDaTrilha.module.css'
import { coresDe } from './tema'

/** A próxima lição da Trilha, no Início: um toque e a pessoa já está nela. */
export function CartaoDaTrilha() {
  const partidas = useLicoes()
  const noMeio = useNoMeio()
  if (!partidas) return <div className={css.espera} />
  const proxima = proximaLicao(UNIDADES, partidas)
  const parte = proxima ? UNIDADES.indexOf(proxima.unidade) : UNIDADES.length - 1
  const feitas = feitasNaTrilha(partidas)
  const quantas = UNIDADES.flatMap((u) => u.licoes).filter((l) => feitas.has(l.id)).length
  return (
    <section className={css.cartao} style={coresDe(parte)} aria-labelledby="titulo-trilha">
      <div>
        <h2 id="titulo-trilha">Trilha</h2>
        <p>{quantas ? `${quantas} de ${TOTAL_LICOES} lições` : 'A história da Bíblia em lições curtas'}</p>
        <h3>{proxima ? proxima.licao.titulo : 'Você fez a Trilha inteira'}</h3>
        <p>{proxima ? `Parte ${parte + 1}, lição ${proxima.i + 1}: ${nomeTrecho(lerTrecho(proxima.licao.ref)!)}` : 'Dá para refazer qualquer lição quando quiser.'}</p>
      </div>
      {proxima ? (
        <Botao variante="claro" href={`/licao?l=${proxima.licao.id}`} onClick={pedirCortina}>
          {noMeio.has(proxima.licao.id) ? 'Continuar' : 'Começar'}
        </Botao>
      ) : (
        <Botao variante="claro" href="/trilha">
          Ver a Trilha
        </Botao>
      )}
    </section>
  )
}

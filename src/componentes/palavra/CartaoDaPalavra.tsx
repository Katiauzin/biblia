'use client'
import { useConsulta } from '@/dados/consulta'
import { partidaDoDia } from '@/dados/jogo'
import { diaCorrido } from '@/nucleo/calendario'
import type { Partida } from '@/nucleo/guardados'
import { PONTOS, TENTATIVAS } from '@/nucleo/palavra'
import { Botao } from '../Botao'
import { useAgora } from '../inicio/useAgora'
import { pedirCortina } from '../jogo/Cortina'
import css from './CartaoDaPalavra.module.css'
import { completa, contas, diaDe, lerDoDia } from './guardada'

/** A palavra do dia em outras telas: por fazer, no meio ou feita. Sem `hoje`, usa a data do aparelho. */
export function CartaoDaPalavra({ hoje }: { hoje?: Date }) {
  const agora = useAgora()
  const data = hoje ?? agora
  const dia = data && diaCorrido(data)
  const daAba = (guardada?: Partida) => {
    const minha = lerDoDia()
    const r = minha && diaDe(minha) === dia ? minha : null
    return { feita: guardada ?? (r && completa(r) ? contas(r) : undefined), r }
  }
  const lido = useConsulta(async () => (dia === null ? undefined : daAba(await partidaDoDia(dia, 'palavra'))), [dia], dia === null ? undefined : daAba())
  const { feita, r } = lido ?? {}
  const n = r?.tentativas.length ?? 0
  const texto = feita ? (feita.certas ? `Descoberta hoje, em ${PONTOS.indexOf(feita.pontos as (typeof PONTOS)[number]) + 1} de ${TENTATIVAS} tentativas. Amanhã tem outra.` : 'Feita hoje. Amanhã tem outra.') : n ? `Você já fez ${n} de ${TENTATIVAS} tentativas.` : '5 letras e 6 tentativas para descobrir.'
  return (
    <section className={css.cartao} data-lido={Boolean(lido)} data-feita={Boolean(feita)} aria-labelledby="palavra-do-dia">
      <div className={css.letras} aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          // A palavra só aparece aqui depois de feita.
          <i key={i}>{feita && r && [...r.palavra.normalize('NFC')][i]?.toLocaleUpperCase('pt-BR')}</i>
        ))}
      </div>
      <div className={css.dentro}>
        <div>
          <h2 id="palavra-do-dia">Palavra do dia</h2>
          <p>{texto}</p>
        </div>
        <Botao variante="claro" href="/palavra-do-dia" onClick={pedirCortina} className={css.acao}>
          {feita ? 'Ver' : n || r?.letras ? 'Continuar' : 'Começar'}
          {feita && <span className="so"> a palavra do dia</span>}
        </Botao>
      </div>
    </section>
  )
}

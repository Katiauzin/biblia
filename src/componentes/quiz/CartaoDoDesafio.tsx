'use client'
import { useEffect } from 'react'
import { useConsulta } from '@/dados/consulta'
import { partidaDoDia } from '@/dados/jogo'
import { diaCorrido } from '@/nucleo/calendario'
import { Botao } from '../Botao'
import { pedirCortina } from '../jogo/Cortina'
import { desafioNaAba, esquecerTerminada } from './aba'
import css from './CartaoDoDesafio.module.css'

/** O desafio do dia, na tela Jogar e no Início. `hoje` é nulo até a tela montar. */
export function CartaoDoDesafio({ hoje }: { hoje: Date | null }) {
  const dia = hoje && diaCorrido(hoje)
  const lido = useConsulta(async () => (dia === null ? undefined : { feita: await partidaDoDia(dia), metade: desafioNaAba(dia) }), [dia], dia === null ? undefined : { feita: undefined, metade: desafioNaAba(dia) })
  // O quiz se abre por esta tela ou pela Jogar: quem chegou aqui já viu o resultado da última partida.
  useEffect(esquecerTerminada, [])
  const { feita, metade } = lido ?? {}
  const seguir = metade ? { nome: 'Continuar', href: '/quiz?modo=dia' } : feita ? { nome: 'Treinar', href: '/quiz' } : { nome: 'Começar', href: '/quiz?modo=dia' }
  return (
    <section className={css.desafio} data-lido={Boolean(lido)} aria-labelledby="desafio">
      <div className={css.fios} aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <i key={i} data-como={feita && !metade ? (i < feita.certas ? 'certa' : 'outra') : undefined} />
        ))}
      </div>
      <div className={css.dentro}>
        <div>
          <h2 id="desafio">Desafio do dia</h2>
          <p>{feita && !metade ? `Feito hoje: ${feita.certas} de ${feita.total}. Amanhã tem outro.` : '5 perguntas, cerca de 2 minutos'}</p>
        </div>
        <Botao href={seguir.href} onClick={pedirCortina} className={css.acao}>
          {seguir.nome}
        </Botao>
      </div>
    </section>
  )
}

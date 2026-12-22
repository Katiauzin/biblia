import type { CSSProperties } from 'react'
import { pontosDe } from '@/dados/progresso'
import type { Guardado } from '@/nucleo/guardados'
import { nivelDe } from '@/nucleo/progresso'
import { Botao } from '../Botao'
import css from './Nivel.module.css'

const numero = (n: number) => n.toLocaleString('pt-BR')

/** O alto da tela Você: nível, pontos e quanto falta. Quem ainda não começou vê um convite. */
export function Nivel({ dados }: { dados: Guardado | null | undefined }) {
  if (dados && !dados.leituras.length && !dados.partidas.length && !dados.dias.length)
    return (
      <section className={css.nivel}>
        <h1>Seu tecido começa aqui</h1>
        <p>Tudo o que você ler e jogar soma pontos e vira mais um pedaço dele.</p>
        <div className={css.acoes}>
          <Botao variante="claro" href="/biblia">
            Escolher um livro
          </Botao>
          <Botao variante="contorno" href="/jogar">
            Jogar
          </Botao>
        </div>
      </section>
    )
  const pontos = dados ? pontosDe(dados) : 0
  const { nivel, de, ate } = nivelDe(pontos)
  const falta = ate - pontos
  return (
    <section className={css.nivel}>
      <h1>{dados ? `Nível ${nivel}` : 'Você'}</h1>
      {dados !== null && (
        <>
          <p className={css.conta}>
            {dados && (
              <>
                {pontos > 0 && `${numero(pontos)} ${pontos === 1 ? 'ponto' : 'pontos'}. `}
                {falta === 1 ? 'Falta 1' : `Faltam ${numero(falta)}`} {pontos > 0 ? '' : 'pontos '}para o nível {nivel + 1}.
              </>
            )}
          </p>
          {/* Os fios do tear esperam, e a parte já feita está tecida. A frase de cima diz o mesmo com números. */}
          <div className={css.tear} aria-hidden="true">
            {dados && pontos > de && <i style={{ '--feito': `${Math.max(3, ((pontos - de) / (ate - de)) * 100)}%` } as CSSProperties} />}
          </div>
        </>
      )}
    </section>
  )
}

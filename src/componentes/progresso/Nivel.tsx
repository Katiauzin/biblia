import type { CSSProperties } from 'react'
import { pontosDe } from '@/dados/progresso'
import type { Guardado } from '@/nucleo/guardados'
import { NIVEIS_COM_NOME, PANO_INICIAL, subida } from '@/nucleo/niveis'
import { Botao } from '../Botao'
import css from './Nivel.module.css'
import { PanoDoNivel } from './PanoDoNivel'

const numero = (n: number) => n.toLocaleString('pt-BR')

/** O alto da tela Você: o nível com o tecido dele, os pontos, quanto falta e o que vem depois. Quem ainda não começou vê um convite. */
export function Nivel({ dados }: { dados: Guardado | null | undefined }) {
  if (dados && !dados.leituras.length && !dados.partidas.length && !dados.dias.length)
    return (
      <section className={css.nivel}>
        <div className={css.alto}>
          <div>
            <h1>Seu tecido começa aqui</h1>
            <p>Tudo o que você ler e jogar soma pontos e vira mais um pedaço dele.</p>
          </div>
          <PanoDoNivel id={PANO_INICIAL} className={css.pano} />
        </div>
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
  if (dados === null)
    return (
      <section className={css.nivel}>
        <h1>Você</h1>
      </section>
    )
  // Enquanto lê, o lugar já está marcado, com o mesmo tamanho.
  const { nivel, nome, etapa, pontos, parte, falta, proximo } = subida(dados ? pontosDe(dados) : 0)
  const { pano } = NIVEIS_COM_NOME[Math.min(nivel, NIVEIS_COM_NOME.length) - 1]
  return (
    <section className={css.nivel}>
      <div className={css.alto}>
        <div>
          <h1>{dados ? `Nível ${nivel}, ${nome}` : 'Você'}</h1>
          <p className={css.conta}>{dados && etapa}</p>
        </div>
        <div className={css.pano}>{dados && <PanoDoNivel key={pano} id={pano} className={css.tece} />}</div>
      </div>
      {/* Os fios do tear esperam, e a parte já feita está tecida. A frase de baixo diz o mesmo com números. */}
      <div className={css.tear} aria-hidden="true">
        {dados && parte > 0 && <i style={{ '--feito': `${Math.max(3, parte * 100)}%` } as CSSProperties} />}
      </div>
      <div className={css.proximo} data-lido={Boolean(dados)}>
        <div>
          <p>
            {pontos > 0 && `${numero(pontos)} ${pontos === 1 ? 'ponto' : 'pontos'}. `}
            {falta === 1 ? 'Falta 1' : `Faltam ${numero(falta)}`} {pontos > 0 ? '' : 'pontos '}para o nível {nivel + 1}.
          </p>
          <p>{proximo.pano ? `Ele se chama ${proximo.nome} e traz este tecido.` : `Ele se chama ${proximo.nome}.`}</p>
        </div>
        {proximo.pano && <PanoDoNivel id={proximo.pano} parte={parte} className={css.previa} />}
      </div>
    </section>
  )
}

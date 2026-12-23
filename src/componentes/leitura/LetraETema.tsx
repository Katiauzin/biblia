import { Chave, Escolha } from '@/componentes/Controles'
import { Folha } from '@/componentes/Folha'
import { LETRA_MAX, LETRA_MIN, mudarAjustes, useAjustes } from '@/dados/ajustes'
import css from './Folhas.module.css'
import { Tamanhos } from './Tamanhos'

const TEMAS = [
  { valor: 'auto', nome: 'Automático' },
  { valor: 'claro', nome: 'Claro' },
  { valor: 'escuro', nome: 'Escuro' },
] as const

/** Sem fundo escurecido: a prévia é o próprio texto. */
export function LetraETema({ aoFechar }: { aoFechar: () => void }) {
  const a = useAjustes()
  const passo = (n: number) => mudarAjustes({ letra: Math.min(LETRA_MAX, Math.max(LETRA_MIN, a.letra + n)) })
  return (
    <Folha titulo="Letra e tema" modal={false} aoFechar={aoFechar} className={`${css.folha} ${css.daLetra}`}>
      <div data-cobre className={css.letra}>
        <Tamanhos />
        <div className={css.tamanho} role="group" aria-label="Tamanho da letra">
          <span>Tamanho da letra</span>
          <button type="button" aria-label="Letra menor" aria-disabled={a.letra <= LETRA_MIN} onClick={() => passo(-2)}>
            A
          </button>
          <output aria-live="polite">{a.letra}</output>
          <button type="button" aria-label="Letra maior" aria-disabled={a.letra >= LETRA_MAX} onClick={() => passo(2)}>
            A
          </button>
        </div>
        <Escolha titulo="Tema" opcoes={TEMAS} valor={a.tema} aoMudar={(tema) => mudarAjustes({ tema })} />
        <Chave rotulo="Texto corrido" ligada={a.corrido} aoMudar={(corrido) => mudarAjustes({ corrido })} />
        <Chave rotulo="Notas do tradutor" ligada={a.notas} aoMudar={(notas) => mudarAjustes({ notas })} />
      </div>
    </Folha>
  )
}

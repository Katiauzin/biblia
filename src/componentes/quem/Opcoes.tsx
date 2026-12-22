import { Peca, Pecas, type Estado } from '../jogo/Pecas'
import css from './Opcoes.module.css'

export type Opcao = { texto: string; estado: Estado; selo?: string }

/** Alternativas de poucas palavras. Em duas colunas, o selo fica embaixo do nome e a peça não muda de tamanho quando ele aparece. */
export function Opcoes({ rotulo, opcoes, duas = true, aoEscolher }: { rotulo: string; opcoes: readonly Opcao[]; duas?: boolean; aoEscolher: (n: number) => void }) {
  return (
    <div className={css.opcoes} data-duas={duas}>
      <Pecas rotulo={rotulo} duas={duas}>
        {opcoes.map(({ texto, estado, selo }, n) => (
          // Fica no caminho do teclado mesmo fora do jogo: assim o foco não se perde.
          <Peca key={texto} tecla={n + 1} estado={estado} selo={selo} className={css.opcao} aria-disabled={estado !== 'livre'} onClick={() => aoEscolher(n)}>
            {texto}
          </Peca>
        ))}
      </Pecas>
    </div>
  )
}

import type { ReactNode } from 'react'
import type { Estado } from '@/dados/sala'
import { BotaoIcone } from '../Botao'
import { Icone } from '../Icone'
import { Campo, type CorDoCampo } from '../jogo/Campo'
import css from './Moldura.module.css'

const REDE = { bem: '', 'sem-internet': 'Sem internet. Continuamos tentando.', 'sem-resposta': 'A sala não está respondendo. Continuamos tentando.' }

/** A tela da sala: o botão de sair, o que vai no alto e o aviso quando a internet falha. */
export function Moldura({
  cor,
  aoSair,
  meio,
  lado,
  rede = 'bem',
  aviso = '',
  largura = 1080,
  children,
}: {
  cor: CorDoCampo
  /** Sem isto, o X só leva de volta aos jogos. */
  aoSair?: () => void
  meio?: ReactNode
  lado?: ReactNode
  rede?: Estado['rede']
  aviso?: string
  largura?: number
  children?: ReactNode
}) {
  const texto = REDE[rede] || aviso
  return (
    <Campo cor={cor} largura={largura}>
      <div className={css.topo}>
        {aoSair ? <BotaoIcone rotulo="Sair da sala" nome="fecha" onClick={aoSair} /> : <BotaoIcone rotulo="Voltar aos jogos" nome="fecha" href="/jogar" />}
        <span className={css.meio}>{meio}</span>
        <span className={css.lado}>{lado}</span>
      </div>
      <p className={css.aviso} role="status">
        {texto && (
          <>
            <Icone nome="aviso" tamanho={20} traco={3} />
            {texto}
          </>
        )}
      </p>
      {children}
    </Campo>
  )
}

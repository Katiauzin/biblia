'use client'
import { useEffect, type Ref } from 'react'
import { useConsulta } from '@/dados/consulta'
import { existe } from '@/dados/itensDeRever'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { lerDeHoje } from '@/dados/rever'
import { tocar as som } from '@/dados/som'
import { diaCorrido } from '@/nucleo/calendario'
import { Botao } from '../Botao'
import { zerar } from '../decor/Moldura'
import { useAgora } from '../inicio/useAgora'
import { useUmToqueSo } from '../ordem/gestos'
import { useTitulo } from '../ordem/useTitulo'
import { Costura, linhas } from './Costura'
import { Fim } from './Fim'
import { chaveDoPasso, confere, guardar, nova, type Partida } from './partida'
import css from './rever.module.css'
import { Tela } from './Tela'
import { Vez } from './Vez'

export function Rever() {
  const [p, mudar, esquecer] = useNaAba<Partida | null>('graoagrao.rever', () => null, (x): x is Partida => confere(x))
  const agora = useAgora()
  const hoje = agora && diaCorrido(agora)
  const lista = useConsulta(async () => (hoje === null ? undefined : lerDeHoje(existe, hoje)), [hoje], [])
  const h1 = useTitulo()
  useUmToqueSo()
  const noAparelho = (x: Partida) =>
    void guardar(x).then((guardou) => {
      if (guardou !== (x.guardou ?? true)) mudar((y) => y && { ...y, guardou })
    })
  // Recarregar logo depois da resposta corta a gravação no meio: guarda de novo, e conta uma vez só.
  useAoAbrir(p, (x) => x && noAparelho(x))
  // O app pode passar a noite aberto nesta tela.
  useEffect(() => {
    if (agora && p && !confere(p)) mudar(null)
  }, [agora, p, mudar])

  if (p === undefined || (!p && !lista)) return <Tela>{null}</Tela>
  if (p && p.atual === p.pontos.length) return <Fim p={p} esquecer={esquecer} h1={h1} />
  if (p) return <Vez key={p.pontos[p.atual].r.item} p={p} mudar={mudar} guardar={noAparelho} h1={h1} />
  if (!lista!.length) return <Nada h1={h1} />
  return (
    <Tela>
      <Costura cores={linhas(lista!.length)} />
      <div className={css.dentro}>
        <h1 ref={h1} tabIndex={-1}>
          Isto você já viu. Vamos passar a agulha de novo?
        </h1>
        <p>{lista!.length === 1 ? 'Hoje é um só.' : `Hoje são ${lista!.length}, um de cada vez. Dá para parar quando quiser.`}</p>
        <Botao
          variante="claro"
          cheio
          onClick={() => {
            som('comeca')
            for (const { item } of lista!) for (const n of [3, 4] as const) zerar(chaveDoPasso(item, n))
            mudar(nova(lista!))
          }}
        >
          Começar
        </Botao>
      </div>
    </Tela>
  )
}

const Nada = ({ h1 }: { h1: Ref<HTMLHeadingElement> }) => (
  <Tela>
    <Costura cores={linhas(2)} firme />
    <div className={css.dentro}>
      <h1 ref={h1} tabIndex={-1}>
        Nada para rever hoje
      </h1>
      <p>O que você errar em um jogo ou guardar de cor volta aqui em outro dia, para ficar na memória.</p>
      <Botao variante="claro" cheio href="/">
        Voltar ao Início
      </Botao>
      <Botao variante="contorno" cheio href="/jogar">
        Escolher um jogo
      </Botao>
    </div>
  </Tela>
)

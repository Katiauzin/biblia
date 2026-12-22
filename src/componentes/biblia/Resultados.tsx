'use client'
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react'
import { useBusca } from '@/dados/busca'
import { podeBuscar, type Onde } from '@/nucleo/busca'
import { acharPassagens } from '@/nucleo/passagens'
import { interpretar, sugerirLivros, totalCapitulos } from '@/nucleo/referencia'
import { Botao } from '../Botao'
import type { Passagem } from '../EscolherPassagem'
import { Achados } from './Achados'
import { Atalhos, destinos } from './Atalhos'
import { lerMarca, marcar } from './endereco'
import { Passagens } from './Passagens'
import css from './Resultados.module.css'

const POR_VEZ = 30

export interface AcoesDaBusca {
  enviar: () => void
}

/** O que aparece embaixo do campo: atalho para a referência, o livro ou a passagem conhecida e os versículos achados. */
export function Resultados({
  acoes,
  texto,
  onde,
  aoMudarOnde,
  aoMudarTexto,
  aoSair,
  aoAbrirLivro,
  aoLer,
}: {
  acoes: Ref<AcoesDaBusca>
  texto: string
  onde: Onde
  aoMudarOnde: (o: Onde) => void
  aoMudarTexto: (t: string) => void
  /** Antes de seguir um resultado. */
  aoSair: () => void
  aoAbrirLivro: (l: string) => void
  aoLer: (p: Passagem) => void
}) {
  const pedido = interpretar(texto)
  const referencia = pedido?.tipo === 'fora' || pedido?.c !== undefined
  const busca = !referencia && podeBuscar(texto) ? texto : ''

  // "Mostrar mais" vale só para esta busca neste filtro.
  const chave = `${onde}|${busca}`
  const [volta] = useState(() => {
    const m = lerMarca()
    return m && new URLSearchParams(location.search).get('q')?.trim() === texto ? m : undefined
  })
  const [aoAbrir] = useState(chave)
  const [mais, setMais] = useState({ chave, quantos: volta?.mostrados ?? POR_VEZ })
  const quantos = mais.chave === chave ? mais.quantos : POR_VEZ
  const resposta = useBusca(busca, onde, quantos)
  const pronta = resposta?.texto === busca && resposta.onde === onde

  // Na volta da leitura, a lista reaparece no mesmo ponto.
  const rolou = useRef(false)
  useLayoutEffect(() => {
    if (!pronta || rolou.current) return
    rolou.current = true
    if (volta?.y && chave === aoAbrir) scrollTo(0, volta.y)
  }, [pronta, volta, chave, aoAbrir])
  useEffect(() => {
    const guardar = () => marcar({ y: scrollY, mostrados: quantos })
    document.addEventListener('click', guardar, true)
    addEventListener('pagehide', guardar)
    return () => {
      document.removeEventListener('click', guardar, true)
      removeEventListener('pagehide', guardar)
    }
  }, [quantos])

  const livros = referencia ? [] : sugerirLivros(texto).slice(0, 4)
  const abrirLivro = (l: string) => (totalCapitulos(l) === 1 ? aoLer({ l, c: 1 }) : aoAbrirLivro(l))
  const [direto] = destinos(pedido)
  const passagens = useMemo(() => (busca ? acharPassagens(busca).slice(0, 3) : []), [busca])

  useImperativeHandle(acoes, () => ({
    enviar() {
      if (direto) return aoLer(direto)
      // A tecla sempre fecha o teclado, que cobriria os capítulos ou os versículos.
      ;(document.activeElement as HTMLElement | null)?.blur()
      // "Judas" é livro e palavra. Quando a palavra existe no texto, fica a lista de versículos.
      if (livros.length && (!busca || (pronta && !resposta.exatos))) abrirLivro(livros[0].id)
    },
  }))

  return (
    <div onClickCapture={(e) => (e.target as HTMLElement).closest('a') && aoSair()}>
      {/* Na busca por palavra não há recado: quem fala é o total. */}
      <Atalhos
        pedido={pedido}
        recado={busca || referencia ? undefined : 'Digite pelo menos duas letras.'}
        fala={passagens.map((p) => p.nome).join(' ou ')}
        aoLer={aoLer}
        aoAbrirLivro={abrirLivro}
      />
      {livros.length > 0 && (
        <div className={css.livros}>
          {livros.map((l, i) => (
            <Botao key={l.id} variante={i || !pedido ? 'suave' : 'ler'} onClick={() => abrirLivro(l.id)}>
              Ir para {l.nome}
            </Botao>
          ))}
        </div>
      )}
      <Passagens passagens={passagens} />
      {busca && (
        <Achados
          onde={onde}
          resposta={resposta}
          pronta={pronta}
          aoMostrarMais={() => setMais({ chave, quantos: quantos + POR_VEZ })}
          aoMudarOnde={aoMudarOnde}
          aoMudarTexto={aoMudarTexto}
        />
      )}
    </div>
  )
}

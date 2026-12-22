'use client'
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { useBusca } from '@/dados/busca'
import { filtrarLivros, podeBuscar, type Onde } from '@/nucleo/busca'
import { infoLivro } from '@/nucleo/livros'
import { formatar, interpretar, totalCapitulos } from '@/nucleo/referencia'
import { Botao } from '../Botao'
import type { Passagem } from '../EscolherPassagem'
import { Achados } from './Achados'
import { lerMarca, marcar } from './endereco'
import css from './Resultados.module.css'

const POR_VEZ = 30

/** Primeiro o livro que o texto diz; depois outros cujo nome começa igual. */
const sugerir = (texto: string, certos: string[]) => [...new Set([...certos, ...filtrarLivros(texto).map((l) => l.id)])].slice(0, 4)

export interface AcoesDaBusca {
  enviar: () => void
}

/** O que aparece embaixo do campo: atalho para a referência ou o livro e os versículos achados. */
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

  const livros = referencia ? [] : sugerir(texto, pedido?.tipo === 'ok' ? [pedido.l, ...pedido.outros] : [])
  const abrirLivro = (l: string) => (totalCapitulos(l) === 1 ? aoLer({ l, c: 1 }) : aoAbrirLivro(l))
  const irPara = pedido?.tipo === 'ok' && pedido.c ? [pedido.l, ...pedido.outros].map((l) => ({ l, c: pedido.c!, v: pedido.v })) : []

  useImperativeHandle(acoes, () => ({
    enviar() {
      if (irPara.length) return aoLer(irPara[0])
      // "Judas" é livro e palavra. Quando a palavra existe no texto, a tecla só fecha o teclado.
      if (livros.length && (!busca || (pronta && !resposta.exatos))) return abrirLivro(livros[0])
      ;(document.activeElement as HTMLElement | null)?.blur()
    },
  }))

  return (
    <div onClickCapture={(e) => (e.target as HTMLElement).closest('a') && aoSair()}>
      {irPara.length > 0 && (
        <div className={css.atalhos}>
          {irPara.map((p, i) => (
            <Botao key={p.l} variante={i ? 'suave' : 'ler'} cheio onClick={() => aoLer(p)}>
              Ir para {formatar(p)}
            </Botao>
          ))}
        </div>
      )}
      {pedido?.tipo === 'fora' && (
        <div className={css.recado}>
          <p>{pedido.mensagem}</p>
          <Botao variante="ler" cheio onClick={() => (pedido.c ? aoLer({ l: pedido.l, c: pedido.c }) : abrirLivro(pedido.l))}>
            Ir para {formatar({ l: pedido.l, c: pedido.c })}
          </Botao>
        </div>
      )}
      {livros.length > 0 && (
        <div className={css.livros}>
          {livros.map((l, i) => (
            <Botao key={l} variante={i || !pedido ? 'suave' : 'ler'} onClick={() => abrirLivro(l)}>
              Ir para {infoLivro(l)!.nome}
            </Botao>
          ))}
        </div>
      )}
      {busca ? (
        <Achados
          onde={onde}
          resposta={resposta}
          pronta={pronta}
          aoMostrarMais={() => setMais({ chave, quantos: quantos + POR_VEZ })}
          aoMudarOnde={aoMudarOnde}
          aoMudarTexto={aoMudarTexto}
        />
      ) : (
        !referencia && <p className={`sub ${css.recado}`}>Digite pelo menos duas letras.</p>
      )}
    </div>
  )
}

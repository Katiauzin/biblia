'use client'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { EscolherPassagem, type Aberto, type Passagem } from '@/componentes/EscolherPassagem'
import { Cabecalho } from '@/componentes/biblia/Cabecalho'
import { lerAberto, lerMarca, marcar, trocarEndereco } from '@/componentes/biblia/endereco'
import { Resultados, type AcoesDaBusca } from '@/componentes/biblia/Resultados'
import { prepararBusca } from '@/dados/busca'
import { LIVROS } from '@/nucleo/livros'
import { enderecoLeitura } from '@/nucleo/referencia'
import css from './biblia.module.css'

const trocarBusca = (mudar: (s: URLSearchParams) => void) => trocarEndereco(mudar, false, { ...lerMarca(), escolhido: undefined })
const nada = () => () => {}
const FILTROS = ['AT', 'NT', ...LIVROS.map((l) => l.id)]

export function TelaBiblia() {
  const params = useSearchParams()
  const router = useRouter()
  const aberto = lerAberto(params)
  const em = params.get('em') ?? ''
  const onde = FILTROS.includes(em) ? em : ''
  const [texto, setTexto] = useState(params.get('q') ?? '')
  const inicial = useSyncExternalStore(
    nada,
    () => lerMarca()?.escolhido,
    () => undefined,
  )
  const acoes = useRef<AcoesDaBusca>(null)

  // O campo responde na hora; o endereço acompanha logo depois, porque o Safari limita as trocas seguidas.
  const escrito = useRef(texto)
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined)
  const gravar = (t = texto) => {
    clearTimeout(relogio.current)
    if (t === escrito.current) return
    escrito.current = t
    trocarBusca((s) => {
      if (t) return s.set('q', t)
      s.delete('q')
      s.delete('em')
    })
  }
  const digitar = (t: string) => {
    setTexto(t)
    clearTimeout(relogio.current)
    relogio.current = setTimeout(() => gravar(t), 300)
  }
  useEffect(() => () => clearTimeout(relogio.current), [])

  // Voltar, avançar ou tocar em "Bíblia" no menu também mudam a busca.
  useLayoutEffect(() => {
    const real = new URLSearchParams(location.search).get('q') ?? ''
    if (real === escrito.current) return
    escrito.current = real
    setTexto(real)
  }, [params])

  // O livro aberto pela busca chega com o foco no nome dele, como o que é tocado na lista.
  const pelaBusca = useRef(false)
  const livroAberto = !texto && aberto?.l
  useEffect(() => {
    if (!livroAberto || !pelaBusca.current) return
    pelaBusca.current = false
    document.querySelector<HTMLElement>('[data-titulo]')?.focus({ preventScroll: true })
  }, [livroAberto])

  const ler = (p: Passagem) => {
    gravar()
    marcar({ escolhido: p })
    router.push(enderecoLeitura(p))
  }

  const irPara = (a: Aberto | null, novo: boolean, daLista = false) =>
    trocarEndereco(
      (s) => {
        for (const k of ['l', 'c', 'q', 'em']) s.delete(k)
        if (a) s.set('l', a.l)
        if (a?.c) s.set('c', String(a.c))
      },
      novo,
      { daLista },
    )
  const abrir = (a: Aberto | null) => {
    const daLista = lerMarca()?.daLista
    if (!a || (aberto?.c && a.l === aberto.l && !a.c)) return daLista ? history.back() : irPara(a, false)
    // Trocar de livro na tela larga não enche o histórico.
    if (aberto && a.l !== aberto.l) return irPara(a, false, daLista)
    irPara(a, true, true)
  }

  return (
    <>
      <Cabecalho texto={texto} aoMudar={digitar} aoFocar={prepararBusca} aoEnviar={() => acoes.current?.enviar()} />
      <div className={css.corpo}>
        {texto.trim() ? (
          <Resultados
            acoes={acoes}
            texto={texto.trim()}
            onde={onde}
            aoMudarOnde={(o) => trocarBusca((s) => (o ? s.set('em', o) : s.delete('em')))}
            aoMudarTexto={digitar}
            aoSair={() => gravar()}
            aoAbrirLivro={(l) => {
              gravar()
              pelaBusca.current = true
              irPara({ l }, true)
            }}
            aoLer={ler}
          />
        ) : (
          <EscolherPassagem inicial={inicial} aoEscolher={ler} tela={{ aberto, aoAbrir: abrir }} />
        )}
      </div>
    </>
  )
}

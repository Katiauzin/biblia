import { useEffect, useRef, useState } from 'react'
import { avisar } from '@/componentes/Avisos'
import { Botao } from '@/componentes/Botao'
import { Icone } from '@/componentes/Icone'
import { carregarLivro } from '@/dados/biblia'
import { marcarLido } from '@/dados/banco'
import { enderecoLeitura, formatar, vizinhos } from '@/nucleo/referencia'
import type { Passagem } from '@/componentes/EscolherPassagem'
import css from './Leitura.module.css'

/** Fim do capítulo: sinal de lido, capítulo seguinte e anterior. */
export function Fim({ l, c, jaLido, doMeio, aoIr }: { l: string; c: number; jaLido: boolean; doMeio: boolean; aoIr: (p: Passagem) => void }) {
  const [lido, setLido] = useState(jaLido)
  const fim = useRef<HTMLDivElement>(null)
  /** Quem usou o botão decide: o app não marca mais sozinho nesta visita. */
  const decidiu = useRef(jaLido)
  const { antes, depois } = vizinhos(l, c)
  const outroLivro = depois && depois.l !== l ? depois.l : null

  useEffect(() => {
    if (decidiu.current) return
    let espera: ReturnType<typeof setTimeout>
    // Quem abriu direto em um versículo do fim só conta como quem leu depois de rolar a tela.
    let conta = !doMeio
    let aqui = false
    const contar = () => {
      clearTimeout(espera)
      if (aqui && conta) espera = setTimeout(marcar, 2000)
    }
    const marcar = async () => {
      if (decidiu.current || document.visibilityState === 'hidden') return
      decidiu.current = true
      if (await marcarLido(l, c)) setLido(true)
    }
    const mexeu = () => {
      if (conta) return
      conta = true
      contar()
    }
    const vigia = new IntersectionObserver(([e]) => {
      aqui = e.isIntersecting
      contar()
    })
    vigia.observe(fim.current!)
    addEventListener('wheel', mexeu, { passive: true })
    addEventListener('touchmove', mexeu, { passive: true })
    addEventListener('keydown', mexeu)
    return () => {
      clearTimeout(espera)
      vigia.disconnect()
      removeEventListener('wheel', mexeu)
      removeEventListener('touchmove', mexeu)
      removeEventListener('keydown', mexeu)
    }
  }, [l, c, doMeio])

  // O livro seguinte já fica pronto para a troca não esperar.
  useEffect(() => {
    if (outroLivro) void carregarLivro(outroLivro).catch(() => {})
  }, [outroLivro])

  const mudar = async (sim: boolean) => {
    decidiu.current = true
    if (await marcarLido(l, c, sim)) setLido(sim)
    else avisar('Não deu para guardar neste aparelho.')
  }
  const ligacao = (p: Passagem, rotulo: string, classe: string) => (
    <a
      className={classe}
      href={enderecoLeitura(p)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        aoIr(p)
      }}
    >
      <small>{rotulo}</small> {formatar(p)}
    </a>
  )

  return (
    <div className={css.fim}>
      <div ref={fim} />
      <div className={css.lido}>
        <span role="status">
          {lido && (
            <>
              <Icone nome="certo" tamanho={20} traco={3} />
              Capítulo lido
            </>
          )}
        </span>
        <Botao variante="texto" className={css.lidoBotao} onClick={() => mudar(!lido)}>
          {lido ? 'Desfazer' : 'Marcar como lido'}
        </Botao>
      </div>
      <nav className={css.vizinhos} aria-label="Outros capítulos">
        {depois ? ligacao(depois, 'Próximo', css.proximo) : <p>Você chegou ao fim do último livro desta edição.</p>}
        {antes && ligacao(antes, 'Anterior', css.anterior)}
      </nav>
    </div>
  )
}

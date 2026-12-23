import { useEffect, useRef, useState } from 'react'
import { avisar } from '@/componentes/Avisos'
import { Botao } from '@/componentes/Botao'
import { Icone } from '@/componentes/Icone'
import { carregarLivro } from '@/dados/biblia'
import { marcarLido } from '@/dados/banco'
import { enderecoLeitura, formatar, vizinhos } from '@/nucleo/referencia'
import type { IdVersao } from '@/nucleo/versoes'
import type { Passagem } from '@/componentes/EscolherPassagem'
import { useNaLeitura } from '@/componentes/planos/useNaLeitura'
import css from './Leitura.module.css'
import { useDeOnde } from './VoltarAoJogo'

/** Letras por segundo de quem lê depressa. */
const RITMO = 40
/** Quanto o botão demora para oferecer o contrário do que acabou de acontecer. O segundo toque de um toque duplo, ou o dedo que já vinha quando o app marcou sozinho, desfaria a marca. */
const TROCA = 400

/** Fim do capítulo: sinal de lido, capítulo seguinte e anterior. `letras` é o tamanho do capítulo. */
export function Fim({ l, c, versao, letras, jaLido, doMeio, aoIr }: { l: string; c: number; versao: IdVersao; letras: number; jaLido: boolean; doMeio: boolean; aoIr: (p: Passagem) => void }) {
  const [lido, setLido] = useState(jaLido)
  /** A marca é de uma visita anterior. */
  const [deAntes, setDeAntes] = useState(jaLido)
  /** O botão oferece desfazer. Segue `lido` um instante depois. */
  const [desfaz, setDesfaz] = useState(jaLido)
  const mudando = useRef(false)
  const fim = useRef<HTMLDivElement>(null)
  /** Quem usou o botão decide: o app não marca mais sozinho nesta visita. Reler um capítulo já lido também conta o dia. */
  const decidiu = useRef(false)
  /** Quem abriu direto em um versículo do fim só conta como quem leu depois de rolar a tela ou de ouvir até o fim. */
  const conta = useRef(!doMeio)
  /** Quando o capítulo inteiro cabe na tela, o fim já aparece ao abrir: a hora em que dá para ter lido. */
  const pronto = useRef<number>(undefined)
  const { antes, depois } = vizinhos(l, c)
  const de = useDeOnde()
  const { marcar: marcarNoPlano, desfazer: desfazerNoPlano, marcou, proxima, quadro } = useNaLeitura(l, c)
  const outroLivro = depois && depois.l !== l ? depois.l : null

  useEffect(() => {
    if (decidiu.current) return
    let espera: ReturnType<typeof setTimeout>
    const abriu = Date.now()
    if (!doMeio) conta.current = true
    let aqui = false
    const contar = () => {
      clearTimeout(espera)
      if (aqui && conta.current) espera = setTimeout(marcar, Math.max(2000, pronto.current! - Date.now()))
    }
    const marcar = async () => {
      if (decidiu.current || document.visibilityState === 'hidden') return
      decidiu.current = true
      mudando.current = true
      const deu = await marcarLido(l, c)
      mudando.current = false
      if (!deu) return
      setLido(true)
      void marcarNoPlano()
    }
    const mexeu = () => {
      if (conta.current) return
      conta.current = true
      contar()
    }
    const vigia = new IntersectionObserver(([e]) => {
      aqui = e.isIntersecting
      pronto.current ??= aqui ? abriu + (letras / RITMO) * 1000 : 0
      contar()
    })
    vigia.observe(fim.current!)
    addEventListener('wheel', mexeu, { passive: true })
    addEventListener('touchmove', mexeu, { passive: true })
    addEventListener('keydown', mexeu)
    return () => {
      clearTimeout(espera)
      // Quem teve tempo de ler, chegou ao fim e já tocou em seguir ou em voltar não precisa esperar os 2 segundos.
      if (aqui && conta.current && Date.now() - abriu >= (letras / RITMO) * 1000) void marcar()
      vigia.disconnect()
      removeEventListener('wheel', mexeu)
      removeEventListener('touchmove', mexeu)
      removeEventListener('keydown', mexeu)
    }
  }, [l, c, letras, doMeio, marcarNoPlano])

  // O livro seguinte já fica pronto para a troca não esperar.
  useEffect(() => {
    if (outroLivro) void carregarLivro(outroLivro, versao).catch(() => {})
  }, [outroLivro, versao])

  useEffect(() => {
    const t = setTimeout(() => setDesfaz(lido), TROCA)
    return () => clearTimeout(t)
  }, [lido])

  const mudar = async () => {
    if (mudando.current || desfaz !== lido) return
    mudando.current = true
    decidiu.current = true
    if (deAntes && marcou) {
      // Nesta visita, só o plano foi marcado: a leitura de antes fica.
      const deu = await desfazerNoPlano()
      if (!deu) avisar('Não deu para guardar neste aparelho.')
      setTimeout(() => (mudando.current = false), TROCA)
      return
    }
    // O plano primeiro: um trecho dele guardado hoje ainda conta o dia, que sai junto com a marca quando nada mais aconteceu.
    if (lido) await desfazerNoPlano()
    const deu = await marcarLido(l, c, !lido)
    mudando.current = false
    if (!deu) return void avisar('Não deu para guardar neste aparelho.')
    setDeAntes(false)
    setLido(!lido)
    if (!lido) void marcarNoPlano()
  }
  const ligacao = (p: Passagem, rotulo: string, classe: string) => (
    <a
      className={classe}
      href={enderecoLeitura({ ...p, de })}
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
    <div>
      <div ref={fim} />
      <div className={css.lido}>
        <span role="status">
          {lido && (
            <>
              <Icone nome="certo" tamanho={20} traco={3} />
              Capítulo lido{marcou && ' e marcado no plano'}
            </>
          )}
        </span>
        <Botao variante="texto" className={css.lidoBotao} onClick={mudar}>
          {!desfaz ? 'Marcar como lido' : deAntes && !marcou ? 'Marcar como não lido' : 'Desfazer'}
        </Botao>
      </div>
      {quadro(aoIr)}
      <nav className={css.vizinhos} aria-label="Outros capítulos">
        {/* Quando a próxima leitura do plano é o capítulo seguinte, ela já está no quadro. */}
        {!depois ? <p>Você chegou ao fim do último livro desta edição.</p> : proxima?.l === depois.l && proxima.c === depois.c ? null : ligacao(depois, 'Próximo', css.proximo)}
        {antes && ligacao(antes, 'Anterior', css.anterior)}
      </nav>
    </div>
  )
}

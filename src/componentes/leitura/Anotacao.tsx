import { useCallback, useEffect, useRef, useState } from 'react'
import { avisar } from '@/componentes/Avisos'
import { Botao } from '@/componentes/Botao'
import { Folha } from '@/componentes/Folha'
import { anotar, NOTA_MAX } from '@/dados/banco'
import { copiar } from '@/dados/compartilhar'
import { referenciaDe } from '@/nucleo/citacao'
import type { Versiculo } from '@/nucleo/tipos'
import css from './Folhas.module.css'

/** Fechar guarda, de qualquer jeito que a pessoa feche. Quem se arrepende usa "Desfazer". */
export function Anotacao({ l, c, verso, quantos, atual, aoFechar }: { l: string; c: number; verso: Versiculo; quantos: number; atual: string; aoFechar: () => void }) {
  const [inicial] = useState(atual)
  const [texto, setTexto] = useState(inicial)
  const [falhou, setFalhou] = useState(false)
  const [copiou, setCopiou] = useState<boolean>()
  const campo = useRef<HTMLTextAreaElement>(null)
  /** O que está escrito e o que já foi guardado. */
  const agora = useRef({ texto: inicial, guardado: inicial })
  const nome = referenciaDe(l, c, [verso])
  const { v } = verso

  const guardar = useCallback(async () => {
    const a = agora.current
    const novo = a.texto.trim()
    if (novo === a.guardado) return true
    const ok = await anotar({ l, c, v }, novo)
    if (ok) a.guardado = novo
    return ok
  }, [l, c, v])

  useEffect(() => {
    // Trocar de app, voltar no navegador ou fechar a aba também guarda.
    const saiu = () => document.visibilityState === 'hidden' && void guardar()
    document.addEventListener('visibilitychange', saiu)
    addEventListener('pagehide', guardar)
    return () => {
      document.removeEventListener('visibilitychange', saiu)
      removeEventListener('pagehide', guardar)
      void guardar()
    }
  }, [guardar])

  useEffect(() => {
    // Só abre o teclado do celular para quem vai escrever.
    const quadro = inicial ? 0 : requestAnimationFrame(() => campo.current?.focus({ preventScroll: true }))
    // O teclado do celular cobre a base da tela: a folha sobe junto com ele.
    const tela = visualViewport
    const subir = () => campo.current?.closest('dialog')?.style.setProperty('--teclado', `${Math.max(0, Math.round(innerHeight - tela!.height - tela!.offsetTop))}px`)
    tela?.addEventListener('resize', subir)
    return () => {
      cancelAnimationFrame(quadro)
      tela?.removeEventListener('resize', subir)
    }
  }, [inicial])

  const fechar = async () => {
    if (!(await guardar())) return setFalhou(true)
    aoFechar()
    const { guardado } = agora.current
    if (guardado === inicial) return
    avisar(guardado ? 'Anotação guardada.' : 'Anotação apagada.', { rotulo: 'Desfazer', fazer: () => void anotar({ l, c, v }, inicial) })
  }
  const mudar = (t: string) => {
    agora.current.texto = t
    setTexto(t)
  }

  return (
    <Folha titulo={`Anotação em ${nome}`} aoFechar={fechar} className={`${css.folha} ${css.anotacao}`}>
      <div className={css.pilha}>
        {quantos > 1 && <p className="sub">Você escolheu {quantos} versículos. A anotação fica no primeiro, {nome}.</p>}
        <textarea
          ref={campo}
          className={css.campo}
          value={texto}
          maxLength={NOTA_MAX}
          rows={5}
          aria-label={`Anotação em ${nome}`}
          placeholder="Escreva o que quiser lembrar"
          onChange={(e) => mudar(e.target.value)}
        />
        {texto.length > NOTA_MAX - 500 && <p className="sub">Cabem mais {NOTA_MAX - texto.length} letras.</p>}
        {falhou ? (
          <>
            <p role="alert">
              {copiou === undefined ? 'Este aparelho não deixou guardar a anotação. Copie o texto antes de sair.' : copiou ? 'Anotação copiada. Cole em um lugar seguro.' : 'Não deu para copiar. Selecione o texto e copie.'}
            </p>
            <Botao cheio icone="copia" onClick={async () => setCopiou(await copiar(texto))}>
              Copiar
            </Botao>
            <Botao variante="texto" cheio onClick={aoFechar}>
              Fechar sem guardar
            </Botao>
          </>
        ) : (
          <div className={css.dupla}>
            {inicial && (
              <Botao
                variante="suave"
                onClick={() => {
                  mudar('')
                  void fechar()
                }}
              >
                Apagar
              </Botao>
            )}
            <Botao onClick={fechar}>Guardar</Botao>
          </div>
        )}
      </div>
    </Folha>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { avisar } from '@/componentes/Avisos'
import { Botao } from '@/componentes/Botao'
import { Folha } from '@/componentes/Folha'
import { anotar, NOTA_MAX, SEM_NOTA, type NotaAtual } from '@/dados/banco'
import { copiar } from '@/dados/compartilhar'
import { guardarRascunho, largarRascunho } from '@/dados/rascunho'
import { nomeTrecho, type Trecho } from '@/nucleo/trecho'
import css from './Folhas.module.css'

const ESPERA = 500

/**
 * Escrever ou mudar a anotação de um trecho. Guarda sozinha enquanto a pessoa escreve, e fechar também guarda,
 * de qualquer jeito que feche. Só apaga quando a pessoa fecha com o campo vazio ou toca em Apagar. "Desfazer" volta atrás.
 * `citacao` é o texto bíblico do trecho, mostrado em poucas linhas para a pessoa ver em que está anotando.
 */
export function Anotacao({ trecho, atual, citacao, aoFechar }: { trecho: Trecho; atual?: NotaAtual; citacao?: string; aoFechar: () => void }) {
  const [inicial] = useState(atual ?? SEM_NOTA)
  const [texto, setTexto] = useState(inicial.texto)
  const [falhou, setFalhou] = useState(false)
  const [copiou, setCopiou] = useState<boolean>()
  const campo = useRef<HTMLTextAreaElement>(null)
  /** O que está escrito e o que já foi guardado. */
  const agora = useRef({ texto: inicial.texto, guardado: inicial })
  const fila = useRef<Promise<boolean>>(Promise.resolve(true))
  const [alvo] = useState(trecho)
  const nome = nomeTrecho(alvo)

  /** Uma gravação de cada vez, na ordem em que foram pedidas. */
  const guardar = useCallback(
    (podeApagar: boolean) =>
      (fila.current = fila.current.then(async () => {
        const a = agora.current
        const novo = a.texto.trim()
        if (novo === a.guardado.texto || (!novo && !podeApagar)) return true
        const fim = await anotar(alvo, novo, a.guardado)
        if (!fim) return false
        a.guardado = fim
        // Outra aba mudou a mesma anotação: as duas foram juntadas, e o campo mostra o resultado.
        if (fim.texto !== novo && a.texto.trim() === novo) {
          a.texto = fim.texto
          setTexto(fim.texto)
        }
        if (a.texto.trim() === a.guardado.texto) largarRascunho()
        return true
      })),
    [alvo],
  )

  useEffect(() => {
    if (texto.trim() === agora.current.guardado.texto) return
    const t = setTimeout(() => void guardar(false), ESPERA)
    return () => clearTimeout(t)
  }, [texto, guardar])

  useEffect(() => {
    // Trocar de app, voltar no navegador ou fechar a aba também guarda.
    const saiu = () => document.visibilityState === 'hidden' && void guardar(false)
    const fechou = () => void guardar(false)
    document.addEventListener('visibilitychange', saiu)
    addEventListener('pagehide', fechou)
    return () => {
      document.removeEventListener('visibilitychange', saiu)
      removeEventListener('pagehide', fechou)
      void guardar(false)
    }
  }, [guardar])

  useEffect(() => {
    // Só abre o teclado do celular para quem vai escrever.
    const quadro = inicial.texto ? 0 : requestAnimationFrame(() => campo.current?.focus({ preventScroll: true }))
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
    if (!(await guardar(true))) return setFalhou(true)
    largarRascunho()
    aoFechar()
    const { guardado } = agora.current
    if (guardado.texto === inicial.texto) return
    avisar(guardado.texto ? 'Anotação guardada.' : 'Anotação apagada.', { rotulo: 'Desfazer', fazer: () => void anotar(alvo, inicial.texto, guardado) })
  }
  const mudar = (t: string) => {
    agora.current.texto = t
    setTexto(t)
    guardarRascunho(alvo, t, agora.current.guardado)
  }

  return (
    <Folha titulo={`Anotação em ${nome}`} aoFechar={fechar} className={`${css.folha} ${css.anotacao}`}>
      <div className={css.pilha}>
        {citacao && <p className={css.citado}>{citacao}</p>}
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
            {inicial.texto && (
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

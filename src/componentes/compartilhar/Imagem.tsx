'use client'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { enviarTexto } from '@/dados/compartilhar'
import { ehApple } from '@/dados/instalacao'
import { compor, FORMATOS, FUNDOS, limparEscolha, nomeDoArquivo, pesosDoTecido, type Escolha as Escolhida, type Fundo } from '@/nucleo/imagem'
import { avisar } from '../Avisos'
import { Botao } from '../Botao'
import { Escolha } from '../Controles'
import { Icone } from '../Icone'
import css from './Compartilhar.module.css'
import { medidas, pintar, pintarTecido, prepararLetras, type Letras } from './pintar'

const CHAVE = 'graoagrao.imagem'
const calmo = () => document.documentElement.dataset.calmo === 'true'

function lerEscolha(): Escolhida {
  try {
    return limparEscolha(JSON.parse(localStorage.getItem(CHAVE) ?? 'null'))
  } catch {
    return limparEscolha(null)
  }
}

/** Alguns navegadores só compartilham texto. Nesses, a ação principal é baixar. */
function enviaArquivo() {
  try {
    return Boolean(navigator.canShare?.({ files: [new File(['a'], 'a.png', { type: 'image/png' })] }))
  } catch {
    return false
  }
}

/** A imagem do versículo, as escolhas e o envio. Só monta no aparelho, depois que o texto chega. */
export function Imagem({ texto, referencia, citacao, aoVoltar }: { texto: string; referencia: string; citacao: string; aoVoltar: () => void }) {
  const [escolha, setEscolha] = useState(lerEscolha)
  const [letras, setLetras] = useState<Letras>()
  const [pronta, setPronta] = useState<{ chave: string; arquivo: File | null }>()
  const [comArquivo] = useState(enviaArquivo)
  /** No iPhone, baixar põe a imagem em Arquivos, longe das fotos. O compartilhamento dele já tem "Salvar Imagem". */
  const [baixa, setBaixa] = useState(() => !comArquivo || !ehApple())
  const tela = useRef<HTMLCanvasElement>(null)
  const ocupado = useRef(false)

  const formato = FORMATOS.find((f) => f.id === escolha.formato)!
  const fundo = FUNDOS.find((f) => f.id === escolha.fundo)!
  const pesos = useMemo(() => pesosDoTecido(texto), [texto])
  const composicoes = useMemo(() => {
    if (!letras) return
    const medir = medidas(letras)
    return new Map(FORMATOS.map((f) => [f.id, compor(texto, referencia, f, medir)]))
  }, [letras, texto, referencia])
  const composicao = composicoes?.get(formato.id)
  const chave = `${referencia} ${fundo.id} ${formato.id}`
  const arquivo = pronta?.chave === chave ? pronta.arquivo : undefined

  const mudar = (parte: Partial<Escolhida>) => {
    const nova = { ...escolha, ...parte }
    setEscolha(nova)
    try {
      localStorage.setItem(CHAVE, JSON.stringify(nova))
    } catch {
      // Bloqueado: a escolha vale até sair da tela.
    }
  }

  useEffect(() => {
    let vivo = true
    void prepararLetras().then((l) => vivo && setLetras(l))
    return () => void (vivo = false)
  }, [])

  useLayoutEffect(() => {
    const e = tela.current
    if (!e || !letras || !composicao) return
    const t = e.getContext('2d')!
    const desenhar = (avanco: number) => pintar(t, formato, fundo, composicao, pesos, letras, avanco)
    let vivo = true
    let quadro = 0
    desenhar(1)
    // O arquivo já fica pronto agora: o iPhone recusa o envio que demora depois do toque. O navegador copia a imagem antes da animação.
    e.toBlob((b) => vivo && setPronta({ chave, arquivo: b && new File([b], nomeDoArquivo(referencia), { type: 'image/png' }) }), 'image/png')
    if (!calmo()) {
      let comeco: number | undefined
      const passo = (agora: number) => {
        comeco ??= agora
        const avanco = Math.min(1, (agora - comeco) / 560)
        desenhar(avanco)
        if (avanco < 1) quadro = requestAnimationFrame(passo)
      }
      desenhar(0)
      quadro = requestAnimationFrame(passo)
    }
    return () => {
      vivo = false
      cancelAnimationFrame(quadro)
    }
  }, [chave, composicao, formato, fundo, letras, pesos, referencia])

  // A moldura cresce ou encolhe até o formato novo, sem esticar a letra.
  const antes = useRef<{ w: number; h: number } | null>(null)
  useLayoutEffect(() => {
    const e = tela.current
    if (!e) return void (antes.current = null)
    e.getAnimations().forEach((a) => a.cancel())
    const [de, para] = [antes.current, { w: e.offsetWidth, h: e.offsetHeight }]
    antes.current = para
    if (!de || calmo() || (de.w === para.w && de.h === para.h)) return
    e.animate([de, para].map(({ w, h }) => ({ width: `${w}px`, height: `${h}px` })), { duration: 280, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
  }, [formato, composicao])

  /** Dois toques contam um só. */
  const umaVez = (f: () => Promise<string>) => async () => {
    if (ocupado.current) return
    ocupado.current = true
    // O iPhone às vezes não avisa que o compartilhamento fechou. Sem este limite, nenhum botão responderia mais.
    const limite = setTimeout(() => (ocupado.current = false), 1500)
    const recado = await f()
    clearTimeout(limite)
    ocupado.current = false
    if (recado) avisar(recado)
  }
  /** O arquivo pode demorar um segundo. Quem toca antes não perde o toque: a imagem sai na hora, ainda dentro dele. */
  const pegarArquivo = () => {
    if (arquivo || !letras || !composicao) return arquivo
    const e = Object.assign(document.createElement('canvas'), { width: formato.w, height: formato.h })
    pintar(e.getContext('2d')!, formato, fundo, composicao, pesos, letras, 1)
    const dados = atob(e.toDataURL('image/png').split(',')[1])
    return dados ? new File([Uint8Array.from(dados, (c) => c.charCodeAt(0))], nomeDoArquivo(referencia), { type: 'image/png' }) : null
  }
  const semImagem = (arquivo: File | null | undefined) => (arquivo === null ? 'Este aparelho não conseguiu criar a imagem. Envie só o texto.' : 'A imagem está quase pronta. Toque de novo.')

  const compartilhar = umaVez(async () => {
    const arquivo = pegarArquivo()
    if (!arquivo) return semImagem(arquivo)
    try {
      await navigator.share({ files: [arquivo] })
      return baixa ? 'Imagem compartilhada.' : 'Pronto.'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return ''
      setBaixa(true)
      return 'Não deu para compartilhar. Tente de novo ou baixe a imagem.'
    }
  })
  const baixar = umaVez(async () => {
    const arquivo = pegarArquivo()
    if (!arquivo) return semImagem(arquivo)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(arquivo)
    a.download = arquivo.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
    avisar(`Imagem baixada: ${arquivo.name}`)
    await new Promise((ok) => setTimeout(ok, 700))
    return ''
  })
  const enviar = umaVez(async () => ({ enviado: 'Texto compartilhado.', cancelado: '', copiado: 'Texto copiado. Cole onde quiser.', falhou: 'Não deu para enviar o texto. Tente de novo.' })[await enviarTexto(citacao)])

  /** O Status é o formato com mais espaço. O que não cabe nele não cabe em nenhum. */
  const cabeNoStatus = composicoes?.get('status')
  return (
    <>
      <div className={css.mesa}>
        {composicao === null ? (
          <div className={css.naoCabe} role="status">
            <h2>{cabeNoStatus ? `Não cabe no formato ${formato.nome}` : 'É texto demais para uma imagem'}</h2>
            <p>{cabeNoStatus ? 'A letra ficaria pequena demais para ler. O formato Status tem mais espaço.' : 'A letra ficaria pequena demais para ler. Escolha menos versículos ou envie só o texto.'}</p>
            <Botao
              variante="contorno"
              onClick={() => {
                if (!cabeNoStatus) return aoVoltar()
                mudar({ formato: 'status' })
                requestAnimationFrame(() => tela.current?.focus({ preventScroll: true }))
              }}
            >
              {cabeNoStatus ? 'Mudar para Status' : 'Escolher menos versículos'}
            </Botao>
          </div>
        ) : (
          <canvas ref={tela} className={css.tela} width={formato.w} height={formato.h} role="img" tabIndex={-1} aria-label={`Imagem com o texto: ${texto} ${referencia}, Bíblia Livre.`} />
        )}
      </div>
      <div className={css.lado}>
        {cabeNoStatus !== null && (
          <>
            <Fundos pesos={pesos} atual={fundo.id} aoMudar={(id) => mudar({ fundo: id })} />
            <div className={css.formato}>
              <Escolha titulo="Formato" opcoes={FORMATOS.map((f) => ({ valor: f.id, nome: f.nome }))} valor={formato.id} aoMudar={(id) => mudar({ formato: id })} />
            </div>
          </>
        )}
        <div className={css.acoes}>
          {composicao !== null && comArquivo && (
            <Botao variante="ler" icone="envia" onClick={compartilhar}>
              Compartilhar imagem
            </Botao>
          )}
          {composicao !== null && baixa && (
            <Botao variante={comArquivo ? 'contorno' : 'ler'} icone={comArquivo ? undefined : 'baixa'} onClick={baixar}>
              Baixar imagem
            </Botao>
          )}
          <Botao variante="contorno" onClick={enviar}>
            Enviar só o texto
          </Botao>
          {composicao !== null && !baixa && <p>Para guardar em Fotos, use Compartilhar imagem.</p>}
        </div>
      </div>
    </>
  )
}

function Fundos({ pesos, atual, aoMudar }: { pesos: readonly number[]; atual: Fundo['id']; aoMudar: (id: Fundo['id']) => void }) {
  const nome = useId()
  return (
    <fieldset className={css.fundos}>
      <legend className="so">Fundo</legend>
      {FUNDOS.map((f) => (
        <label key={f.id}>
          <input type="radio" name={nome} checked={f.id === atual} onChange={() => aoMudar(f.id)} />
          <span className={css.miniatura}>
            <Miniatura fundo={f} pesos={pesos} />
            {f.id === atual && (
              <i>
                <Icone nome="certo" tamanho={18} traco={3.4} />
              </i>
            )}
          </span>
          {f.nome}
        </label>
      ))}
    </fieldset>
  )
}

/** O mesmo tecido da imagem, em ponto pequeno. */
function Miniatura({ fundo, pesos }: { fundo: Fundo; pesos: readonly number[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const t = ref.current!.getContext('2d')!
    t.setTransform(0.25, 0, 0, 0.25, 0, 0)
    pintarTecido(t, fundo, pesos, 1080, 1080, 560)
  }, [fundo, pesos])
  return <canvas ref={ref} width={270} height={270} aria-hidden="true" />
}

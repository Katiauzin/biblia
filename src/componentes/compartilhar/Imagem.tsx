'use client'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { enviarTexto } from '@/dados/compartilhar'
import { ehApple } from '@/dados/instalacao'
import { infoVersao, type IdVersao } from '@/nucleo/versoes'
import { compor, FORMATOS, FUNDOS, limparEscolha, nomeDoArquivo, pesosDoTecido, type Escolha as Escolhida, type Fundo } from '@/nucleo/imagem'
import { avisar } from '../Avisos'
import { Botao } from '../Botao'
import { Escolha } from '../Controles'
import { Icone } from '../Icone'
import css from './Compartilhar.module.css'
import { medidas, pintar, pintarTecido, prepararLetras, prepararPano, type Letras, type Pano } from './pintar'

const CHAVE = 'graoagrao.imagem'
/** Com a trama, o PNG chega a 3,7 MB. Nesta qualidade, o JPEG fica igual ao olho, até em volta das letras, com menos de 1 MB. */
const TIPO = 'image/jpeg'
const QUALIDADE = 0.92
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
    return Boolean(navigator.canShare?.({ files: [new File(['a'], 'a.jpg', { type: TIPO })] }))
  } catch {
    return false
  }
}

const achar = (e: Escolhida) => ({ formato: FORMATOS.find((f) => f.id === e.formato)!, fundo: FUNDOS.find((f) => f.id === e.fundo)! })
const chaveDe = (referencia: string, e: Escolhida) => `${referencia} ${e.fundo} ${e.formato}`

/** Espera a tela mostrar o que já mudou, e só então faz o que pesa. Devolve o que desiste. */
function depoisDeMostrar(f: () => void) {
  let vez: ReturnType<typeof setTimeout>
  const quadro = requestAnimationFrame(() => (vez = setTimeout(f)))
  return () => {
    cancelAnimationFrame(quadro)
    clearTimeout(vez)
  }
}

/** A imagem do versículo, as escolhas e o envio. Só monta no aparelho, depois que o texto chega. */
export function Imagem({ texto, referencia, versao, citacao, aviso, aoVoltar }: { texto: string; referencia: string; versao: IdVersao; citacao: string; aviso?: string; aoVoltar: () => void }) {
  const [escolha, setEscolha] = useState(lerEscolha)
  /** A escolha que está pintada. Vem um quadro depois: pintar pesa, e o botão tocado muda antes. */
  const [pintada, setPintada] = useState(escolha)
  const [pecas, setPecas] = useState<{ letras: Letras; pano?: Pano }>()
  const [pronta, setPronta] = useState<{ chave: string; arquivo: File | null }>()
  const [comArquivo] = useState(enviaArquivo)
  /** No iPhone, baixar põe a imagem em Arquivos, longe das fotos. O compartilhamento dele já tem "Salvar Imagem". */
  const [baixa, setBaixa] = useState(() => !comArquivo || !ehApple())
  const tela = useRef<HTMLCanvasElement>(null)
  const ocupado = useRef(false)
  const focar = useRef(false)

  const { nome: nomeDaVersao, sigla } = infoVersao(versao)
  const credito = `${nomeDaVersao} (${sigla})`
  const { formato, fundo } = achar(pintada)
  const pesos = useMemo(() => pesosDoTecido(texto), [texto])
  const composicoes = useMemo(() => {
    if (!pecas) return
    const medir = medidas(pecas.letras)
    return new Map(FORMATOS.map((f) => [f.id, compor(texto, referencia, f, medir)]))
  }, [pecas, texto, referencia])
  const composicao = composicoes?.get(formato.id)
  const chave = chaveDe(referencia, pintada)
  const nome = nomeDoArquivo(referencia).replace(/png$/, 'jpg')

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
    void Promise.all([prepararLetras(), prepararPano()]).then(([letras, pano]) => vivo && setPecas({ letras, pano }))
    return () => void (vivo = false)
  }, [])

  useEffect(() => depoisDeMostrar(() => setPintada(escolha)), [escolha])
  useLayoutEffect(() => {
    const e = tela.current
    if (!e || !pecas || !composicao) return
    pintar(e.getContext('2d')!, formato, fundo, composicao, pesos, pecas.letras, pecas.pano, credito)
    if (focar.current) e.focus({ preventScroll: true })
    focar.current = false
    let vivo = true
    // O arquivo fica pronto antes de a pessoa pedir: o iPhone recusa o envio que demora depois do toque.
    const desistir = depoisDeMostrar(() => e.toBlob((b) => vivo && setPronta({ chave, arquivo: b && new File([b], nome, { type: TIPO }) }), TIPO, QUALIDADE))
    return () => {
      vivo = false
      desistir()
    }
  }, [chave, composicao, credito, formato, fundo, nome, pecas, pesos])

  // O pano desenrola, de cima para baixo. A imagem já está pintada: pintar a cada quadro pesaria em celular simples.
  const temTela = Boolean(composicao)
  useLayoutEffect(() => {
    if (!temTela || calmo()) return
    const a = tela.current!.animate({ clipPath: ['inset(0 0 100%)', 'inset(0)'] }, { duration: 460, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
    return () => a.cancel()
  }, [temTela, fundo])

  // A moldura cresce ou encolhe até o formato novo, sem esticar a letra.
  const antes = useRef<{ w: number; h: number } | null>(null)
  const crescendo = useRef<Animation>(null)
  useLayoutEffect(() => {
    const e = tela.current
    if (!e) return void (antes.current = null)
    crescendo.current?.cancel()
    const [de, para] = [antes.current, { w: e.offsetWidth, h: e.offsetHeight }]
    antes.current = para
    if (!de || calmo() || (de.w === para.w && de.h === para.h)) return
    crescendo.current = e.animate([de, para].map(({ w, h }) => ({ width: `${w}px`, height: `${h}px` })), { duration: 280, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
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
  /** O arquivo pode demorar um segundo. Quem toca antes não perde o toque nem manda a imagem anterior: a escolhida sai na hora, ainda dentro dele. */
  const pegarArquivo = () => {
    if (pronta?.arquivo && pronta.chave === chaveDe(referencia, escolha)) return pronta.arquivo
    const { formato, fundo } = achar(escolha)
    const composicao = composicoes?.get(formato.id)
    if (!pecas || !composicao) return
    const e = Object.assign(document.createElement('canvas'), { width: formato.w, height: formato.h })
    pintar(e.getContext('2d')!, formato, fundo, composicao, pesos, pecas.letras, pecas.pano, credito)
    const dados = atob(e.toDataURL(TIPO, QUALIDADE).split(',')[1])
    return dados ? new File([Uint8Array.from(dados, (c) => c.charCodeAt(0))], nome, { type: TIPO }) : null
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
                focar.current = true
                mudar({ formato: 'status' })
              }}
            >
              {cabeNoStatus ? 'Mudar para Status' : 'Escolher menos versículos'}
            </Botao>
          </div>
        ) : (
          <canvas ref={tela} className={css.tela} width={formato.w} height={formato.h} role="img" tabIndex={-1} aria-label={`Imagem com o texto: ${texto} ${referencia}, ${nomeDaVersao}.`} />
        )}
        {aviso && <p>{aviso}</p>}
      </div>
      <div className={css.lado}>
        {cabeNoStatus !== null && (
          <>
            <Fundos pesos={pesos} pecas={pecas} atual={escolha.fundo} aoMudar={(id) => mudar({ fundo: id })} />
            <div className={css.formato}>
              <Escolha titulo="Formato" opcoes={FORMATOS.map((f) => ({ valor: f.id, nome: f.nome }))} valor={escolha.formato} aoMudar={(id) => mudar({ formato: id })} />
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

function Fundos({ pesos, pecas, atual, aoMudar }: { pesos: readonly number[]; pecas?: { pano?: Pano }; atual: Fundo['id']; aoMudar: (id: Fundo['id']) => void }) {
  const nome = useId()
  return (
    <fieldset className={css.fundos}>
      <legend className="so">Fundo</legend>
      {FUNDOS.map((f) => (
        <label key={f.id}>
          <input type="radio" name={nome} checked={f.id === atual} onChange={() => aoMudar(f.id)} />
          <span className={css.miniatura}>
            <Miniatura fundo={f} pesos={pesos} pecas={pecas} />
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
function Miniatura({ fundo, pesos, pecas }: { fundo: Fundo; pesos: readonly number[]; pecas?: { pano?: Pano } }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (!pecas) return
    const t = ref.current!.getContext('2d')!
    const escala = 0.25
    t.setTransform(escala, 0, 0, escala, 0, 0)
    pintarTecido(t, fundo, pesos, 1080, 1080, 560, pecas.pano, { escala })
  }, [fundo, pesos, pecas])
  return <canvas ref={ref} width={270} height={270} aria-hidden="true" />
}

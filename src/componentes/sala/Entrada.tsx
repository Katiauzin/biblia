'use client'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAjustes } from '@/dados/ajustes'
import { criar, entrar, espiar, voltarAoComeco, type Estado, type Falha } from '@/dados/sala'
import { cortarNome } from '@/nucleo/grupo'
import { lerCodigoDaSala, limparNome, MAX_PESSOAS, TAMANHO_DO_CODIGO, type Visao } from '@/nucleo/sala'
import { Botao } from '../Botao'
import { PanoDoNivel } from '../progresso/PanoDoNivel'
import { Codigo } from './Codigo'
import css from './Entrada.module.css'
import { listar, POR_QUE } from './frases'
import { Moldura } from './Moldura'

/** Fica só com as letras do código, mesmo quando a pessoa cola o convite inteiro. */
export const soOCodigo = (s: string) => (/[?&]c=([a-z]+)/i.exec(s)?.[1] ?? s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, TAMANHO_DO_CODIGO)

/** Quem já está na sala do convite e se dá para entrar agora. */
function quemEsta({ placar, momento }: Visao) {
  const nomes = placar.filter((x) => !x.saiu).map((x) => x.nome)
  if (nomes.length >= MAX_PESSOAS) return POR_QUE.cheia
  const la = nomes.length ? `${nomes.length > 3 ? `${nomes.length} pessoas` : listar(nomes)} já ${nomes.length === 1 ? 'está' : 'estão'} na sala.` : 'A sala está vazia.'
  return momento.fase === 'espera' || momento.fase === 'fim' ? la : `${la} A partida já começou, e você entra na próxima pergunta.`
}

/** Antes da sala: o nome da pessoa, criar uma sala ou entrar em uma. Quem abriu um convite só confere o nome e entra. */
export function Entrada({ convite, saiuPor, outra }: Pick<Estado, 'convite' | 'saiuPor' | 'outra'>) {
  const { apelido, pano } = useAjustes()
  const [digitado, setDigitado] = useState<string>()
  const nome = digitado ?? apelido
  const [codigo, setCodigo] = useState('')
  const [comCodigo, setComCodigo] = useState(convite === 'errado')
  const [indo, setIndo] = useState<'criar' | 'entrar'>()
  const [erro, setErro] = useState<{ onde: 'nome' | 'codigo' | 'sala'; texto: string } | undefined>(
    saiuPor ? { onde: 'sala', texto: saiuPor === 'nao-existe' ? 'A sala em que você estava não existe mais. Uma sala some sozinha em até dois dias.' : POR_QUE[saiuPor] } : convite === 'errado' ? { onde: 'codigo', texto: 'O convite veio com o código incompleto. Peça as letras para quem criou a sala.' } : undefined,
  )
  const [sala, setSala] = useState<Visao | Falha>()
  const alto = useRef<HTMLHeadingElement>(null)
  const campoNome = useRef<HTMLInputElement>(null)
  const campoCodigo = useRef<HTMLInputElement>(null)

  useEffect(() => {
    scrollTo({ top: 0, behavior: 'instant' })
    alto.current?.focus({ preventScroll: true })
  }, [])
  const espiado = convite && convite !== 'errado' ? convite : undefined
  useEffect(() => {
    if (espiado) void espiar(espiado).then(setSala)
  }, [espiado])
  const sumiu = sala === 'nao-existe'
  const convidado = espiado && !sumiu ? espiado : undefined

  const falhou = (falha: Falha | null) => {
    setIndo(undefined)
    if (!falha) return
    const onde = falha === 'sem-nome' ? 'nome' : falha === 'nao-existe' && !convidado ? 'codigo' : 'sala'
    setErro({ onde, texto: POR_QUE[falha] })
    if (onde === 'nome') campoNome.current?.focus()
    if (onde === 'codigo') campoCodigo.current?.focus()
  }
  /** O nome pronto, ou nada quando falta escrever. */
  const nomePronto = () => {
    const limpo = limparNome(nome)
    if (!limpo) falhou('sem-nome')
    return limpo
  }
  const aoCriar = async () => {
    const limpo = nomePronto()
    if (!limpo || indo) return
    setErro(undefined)
    setIndo('criar')
    falhou(await criar(limpo))
  }
  const aoEntrar = async () => {
    const limpo = nomePronto()
    if (!limpo || indo) return
    const c = convidado ?? lerCodigoDaSala(codigo)
    if (!c) {
      setErro({ onde: 'codigo', texto: codigo.length < TAMANHO_DO_CODIGO ? `Faltam letras: o código tem ${TAMANHO_DO_CODIGO}.` : POR_QUE['nao-existe'] })
      return campoCodigo.current?.focus()
    }
    setErro(undefined)
    setIndo('entrar')
    falhou(await entrar(c, limpo))
  }
  const aoEnviar = (e: FormEvent) => {
    e.preventDefault()
    if (convidado || comCodigo) void aoEntrar()
    else campoNome.current?.blur()
  }
  const aviso = (onde: 'nome' | 'codigo' | 'sala') =>
    erro?.onde === onde && (
      <p id={`erro-${onde}`} className={css.erro} role="alert">
        {erro.texto}
      </p>
    )

  return (
    <Moldura cor="mate" largura={9999}>
      <div className={css.entrada}>
        <header className={css.titulo}>
          <h1 ref={alto} tabIndex={-1}>
            {convidado ? 'Um convite para jogar' : sumiu ? 'Esta sala não existe mais' : 'Jogar com amigos'}
          </h1>
          <p role={espiado ? 'status' : undefined}>
            {convidado
              ? sala && typeof sala !== 'string'
                ? quemEsta(sala)
                : 'Ponha o seu nome para entrar na sala.'
              : sumiu
                ? 'Uma sala some sozinha em até dois dias. Crie outra e chame todo mundo de novo.'
                : `Cada um no próprio celular, de 2 a ${MAX_PESSOAS} pessoas, perto ou longe.`}
          </p>
          {convidado && <Codigo codigo={convidado} />}
        </header>
        <form className={css.folha} onSubmit={aoEnviar} noValidate>
          <div className={css.campos}>
            {aviso('sala')}
            <label className={css.rotulo} htmlFor="seu-nome">
              Seu nome
            </label>
            <div className={css.nome}>
              <PanoDoNivel id={pano} className={css.pano} />
              <input
                ref={campoNome}
                id="seu-nome"
                value={nome}
                autoComplete="off"
                autoCapitalize="words"
                spellCheck={false}
                enterKeyHint={convidado || comCodigo ? 'go' : 'done'}
                aria-invalid={erro?.onde === 'nome' || undefined}
                aria-describedby={erro?.onde === 'nome' ? 'erro-nome' : 'como-veem'}
                onChange={(e) => {
                  setDigitado(cortarNome(e.target.value))
                  if (erro?.onde === 'nome') setErro(undefined)
                }}
              />
            </div>
            {aviso('nome') || (
              <p id="como-veem" className="sub">
                Os outros veem este nome e o seu tecido.
              </p>
            )}
            {!convidado && comCodigo && (
              <div className={css.comCodigo}>
                <label className={css.rotulo} htmlFor="codigo">
                  Código da sala
                </label>
                <input
                  ref={campoCodigo}
                  id="codigo"
                  className={css.codigo}
                  value={codigo}
                  autoFocus={convite !== 'errado'}
                  autoComplete="off"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  aria-invalid={erro?.onde === 'codigo' || undefined}
                  aria-describedby={erro?.onde === 'codigo' ? 'erro-codigo' : undefined}
                  onChange={(e) => {
                    setCodigo(soOCodigo(e.target.value))
                    if (erro?.onde === 'codigo') setErro(undefined)
                  }}
                />
                {aviso('codigo')}
              </div>
            )}
            <div className={css.acoes}>
              {convidado || comCodigo ? (
                <>
                  <Botao cheio type="submit" aria-disabled={Boolean(indo)}>
                    {indo === 'entrar' ? 'Entrando...' : 'Entrar na sala'}
                  </Botao>
                  <Botao
                    variante="contorno"
                    cheio
                    onClick={() => {
                      setErro(undefined)
                      setComCodigo(false)
                      if (outra || convite) voltarAoComeco()
                      alto.current?.focus()
                    }}
                  >
                    {outra ? 'Voltar para a sala em que estou' : convidado ? 'Agora não' : 'Voltar'}
                  </Botao>
                </>
              ) : (
                <>
                  <Botao cheio onClick={aoCriar} aria-disabled={Boolean(indo)}>
                    {indo === 'criar' ? 'Criando a sala...' : 'Criar uma sala'}
                  </Botao>
                  <Botao
                    variante="contorno"
                    cheio
                    onClick={() => {
                      setErro(undefined)
                      setComCodigo(true)
                    }}
                  >
                    Entrar com um código
                  </Botao>
                </>
              )}
            </div>
            <p className={`sub ${css.privacidade}`}>Só o seu nome, o tecido e as respostas vão pela internet, e somem em até dois dias. Sem cadastro e sem chat.</p>
          </div>
        </form>
      </div>
    </Moldura>
  )
}

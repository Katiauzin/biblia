'use client'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { useAjustes } from '@/dados/ajustes'
import { telaDeAntes } from '@/dados/caminho'
import { useNaAba } from '@/dados/naAba'
import { guardarPassoDeCor, itemDeCor, refDeCor, useRever } from '@/dados/rever'
import { tocar as som } from '@/dados/som'
import { diaCorrido } from '@/nucleo/calendario'
import { referenciaDe } from '@/nucleo/citacao'
import { daParte, MAX_PALAVRAS, partes as emPartes, PASSOS_DE_COR, quandoVolta, type Parte } from '@/nucleo/decor'
import { palavrasDe } from '@/nucleo/jogos'
import { codigo, enderecoLeitura, formatar } from '@/nucleo/referencia'
import { acharVerso, textoDe } from '@/nucleo/texto'
import type { Ref } from '@/nucleo/tipos'
import { BASE, IDS_VERSOES, type IdVersao, infoVersao } from '@/nucleo/versoes'
import { Botao } from '../Botao'
import { useCapitulo } from '../inicio/useCapitulo'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Retorno } from '../jogo/Retorno'
import { mostrarRetorno } from '../quem/toques'
import { useTitulo } from '../ordem/useTitulo'
import { Abertura } from './Abertura'
import { Completar } from './Completar'
import css from './decor.module.css'
import { Fim } from './Fim'
import { LevantarPano } from './LevantarPano'
import { Montar } from './Montar'
import { PrimeiraLetra } from './PrimeiraLetra'
import { chaveDoTreino, zerar } from './treinos'

const FIM = PASSOS_DE_COR.length
const ABERTURA = -1

interface Estado {
  versao: IdVersao
  parte?: Parte
  /** O passo na tela, de 0 a 3. Antes deles, a abertura; depois, o fim. */
  passo: number
  /** O passo da tela terminou, e a pessoa ainda não seguiu. */
  pronto?: boolean
  /** Quantas palavras ela precisou ver no passo 3. */
  vistas?: number
  /** Até onde chegou, para quando o aparelho não guarda. */
  feito: number
  guardou?: boolean
}
const confere = (x: unknown): x is Estado | null => {
  const e = x as Estado | null
  return e === null || (IDS_VERSOES.includes(e.versao) && Number.isInteger(e.passo) && e.passo >= ABERTURA && e.passo <= FIM && Number.isInteger(e.feito))
}

const DEPOIS = ['As palavras voltaram para o lugar, e o bordado está riscado.', 'Você montou o versículo, e o bordado chegou à metade.']
/** O que dizer no fim do passo 3, sem julgar. */
function comoFoi(vistas: number, texto: string) {
  if (!vistas) return 'Só com as primeiras letras! O bordado está cheio.'
  if (vistas * 3 > palavrasDe(texto).length) return 'Cada vez que você diz, ele fica mais seu. O bordado está cheio.'
  return `Você viu ${vistas} ${vistas === 1 ? 'palavra' : 'palavras'} e disse as outras. O bordado está cheio.`
}

/** Um versículo, do primeiro passo ao fim. Quem sai no meio volta para o passo em que estava. */
export function Treino({ onde }: { onde: Ref }) {
  const cod = codigo(onde)
  const chave = chaveDoTreino(cod)
  const router = useRouter()
  const { versao: lida } = useAjustes()
  const revisoes = useRever()
  // Um versículo comprido tem um treino para cada parte. O mais recente vem primeiro.
  const treinos = (revisoes ?? []).filter((r) => r.decor && refDeCor(r.item) === cod).sort((a, b) => b.em - a.em)
  const ultimo = treinos[0]?.decor
  const [t, mudar] = useNaAba<Estado | null>(chave, () => null, confere)
  const h1 = useTitulo()

  const abriu = t !== undefined && revisoes !== undefined
  // Continua no texto em que já treinou. O primeiro treino é na versão que a pessoa lê.
  const e: Estado = t ?? { versao: ultimo?.versao ?? lida, passo: ABERTURA, feito: 0 }
  const { cap, erro, tentar } = useCapitulo(abriu ? onde.l : undefined, onde.c, e.versao)

  // O fim é de quem acabou de chegar a ele, ou foi ler e voltou. Quem abre o versículo outro dia começa pela abertura.
  const velho = t?.passo === FIM
  useEffect(() => {
    if (velho && history.state?.guardado !== cod) mudar((a) => (a?.guardou === false ? { ...a, passo: ABERTURA } : null))
  }, [velho, cod, mudar])

  // Com o celular deitado, o retorno entra abaixo do fim da tela.
  const pronto = t?.pronto
  useEffect(() => {
    if (pronto) mostrarRetorno()
  }, [pronto])

  /** Para a tela de onde a pessoa veio, que pode ser a lista daqui mesmo. Quem abriu o endereço direto vai para a lista. */
  const sair = (ev?: { preventDefault(): void }) => {
    if (!telaDeAntes()) return ev ? undefined : router.push('/de-cor')
    ev?.preventDefault()
    history.back()
  }
  const barra = (titulo = 'Guardar de cor') => <Barra sair="/de-cor" rotulo="Sair" aoSair={sair} titulo={titulo} />

  const verso = abriu && cap ? acharVerso(cap, onde.v) : undefined
  const inteiro = verso ? textoDe(verso) : ''
  const referencia = verso ? referenciaDe(onde.l, onde.c, [verso]) : formatar(onde)
  const daVersao = infoVersao(e.versao).curto

  if (!inteiro)
    return (
      <Campo cor="jenipapo">
        {barra()}
        <div className={css.recado}>
          <h1 ref={h1} tabIndex={-1}>
            {erro ? 'Este livro ainda não está no aparelho' : cap ? 'Este versículo está só na nota' : referencia}
          </h1>
          {erro || cap ? (
            <div role="alert">
              <p>{erro ? 'A internet não respondeu. Quando ela voltar, o versículo abre aqui.' : `Na ${daVersao}, ele não aparece no meio do texto.`}</p>
              {erro && (
                <Botao cheio variante="claro" onClick={tentar}>
                  Tentar de novo
                </Botao>
              )}
              {e.versao === BASE ? (
                <Botao cheio variante="contorno" href="/de-cor">
                  Escolher outro versículo
                </Botao>
              ) : (
                <Botao cheio variante={erro ? 'contorno' : 'claro'} onClick={() => mudar({ versao: BASE, passo: ABERTURA, feito: 0 })}>
                  Treinar na {infoVersao(BASE).curto}
                </Botao>
              )}
            </div>
          ) : (
            <p role="status">Abrindo o versículo</p>
          )}
        </div>
      </Campo>
    )

  const total = palavrasDe(inteiro).length
  const cortado = total > MAX_PALAVRAS ? emPartes(inteiro) : []
  const partes = cortado.length > 1 ? cortado : []
  const doAparelho = (p?: Parte) => treinos.find((r) => r.decor!.versao === e.versao && r.decor!.de === p?.de && r.decor!.ate === p?.ate)
  // Sem escolha, a parte que ficou no meio. Depois, a primeira que falta guardar.
  const noMeio = ultimo && ultimo.versao === e.versao && ultimo.feito < FIM && ultimo.de !== undefined ? { de: ultimo.de, ate: ultimo.ate! } : undefined
  const parte = partes.length ? ([e.parte, noMeio].find((p) => p && p.ate < total) ?? partes.find((p) => doAparelho(p)?.decor?.feito !== FIM) ?? partes[0]) : undefined
  const texto = daParte(inteiro, parte)
  const revisao = doAparelho(parte)
  const feito = Math.max(e.feito, revisao?.decor?.feito ?? 0)
  // O mesmo treino em outra versão só sai quando este já tem um passo feito: quem desiste antes não perde nada.
  const emOutra = revisao ? undefined : treinos.find((r) => r.item === itemDeCor(cod, parte))

  const guardar = (n: number) => void guardarPassoDeCor(cod, n, e.versao, parte).then((ok) => mudar((a) => a && { ...a, guardou: ok }))
  const ir = (passo: number) => {
    zerar(`${chave}.${passo}`)
    mudar({ versao: e.versao, parte, passo, feito })
  }
  const terminar = (vistas?: number) => {
    mudar({ ...e, parte, feito: Math.max(feito, e.passo + 1), pronto: true, vistas })
    guardar(e.passo + 1)
  }

  if (e.passo === ABERTURA)
    return (
      <Abertura
        {...{ barra: barra(), h1, referencia, texto: inteiro, partes, parte, feito }}
        feitos={partes.map((p) => doAparelho(p)?.decor?.feito ?? 0)}
        versao={e.versao}
        outra={lida === e.versao ? undefined : lida}
        aoTrocar={(versao) => mudar({ versao, passo: ABERTURA, feito: 0 })}
        aoEscolher={(p) => mudar({ versao: e.versao, parte: p, passo: ABERTURA, feito: 0 })}
        troca={Boolean(emOutra?.decor?.feito)}
        comecar={(passo) => {
          som('toque')
          ir(passo)
          // Quem começou já encontra o versículo na lista dele.
          if (!revisao && !emOutra) guardar(0)
        }}
      />
    )
  if (e.passo === FIM)
    return (
      <Fim
        {...{ barra: barra(), h1, texto, referencia }}
        versao={e.versao}
        ler={enderecoLeitura({ ...onde, de: 'de-cor' })}
        compartilhar={`/compartilhar?ref=${cod}${e.versao === BASE ? '' : `&versao=${e.versao}`}`}
        volta={revisao?.decor?.feito === FIM && !revisao.fora ? quandoVolta(revisao.vence - diaCorrido(new Date())) : undefined}
        guardou={e.guardou !== false}
      />
    )

  const passo = {
    chave: `${chave}.${e.passo}`,
    texto,
    referencia,
    barra: barra(`Passo ${e.passo + 1} de ${FIM}`),
    h1,
    feito,
    retorno: e.pronto ? (
      <Retorno
        acertou
        ver={
          <Botao variante="contorno" onClick={() => sair()}>
            Parar aqui
          </Botao>
        }
        seguir={{ nome: 'Próximo passo', aoTocar: () => ir(e.passo + 1) }}
      >
        {DEPOIS[e.passo] ?? comoFoi(e.vistas ?? 0, texto)} {e.guardou === false ? 'Este aparelho não deixou guardar, então vale até você fechar o app.' : 'Se parar agora, dá para continuar outro dia.'}
      </Retorno>
    ) : undefined,
  }
  if (e.passo === 0) return <Completar {...passo} aoTerminar={() => terminar()} />
  if (e.passo === 1) return <Montar {...passo} aoTerminar={() => terminar()} />
  if (e.passo === 2) return <PrimeiraLetra {...passo} aoTerminar={(_, vistas) => terminar(vistas)} />
  return (
    <LevantarPano
      {...passo}
      aoTerminar={(lembrou) => {
        if (!lembrou) return ir(2)
        som('fim')
        history.replaceState({ ...history.state, guardado: cod }, '')
        mudar({ ...e, parte, passo: FIM, feito: FIM })
        guardar(FIM)
      }}
    />
  )
}

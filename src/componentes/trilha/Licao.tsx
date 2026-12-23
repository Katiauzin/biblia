'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'next/navigation'
import { useEffect, useMemo, type CSSProperties, type ReactNode, type Ref } from 'react'
import { banco, favoritar, insistir } from '@/dados/banco'
import { useAoAbrir, useNaAba } from '@/dados/naAba'
import { errou } from '@/dados/rever'
import { tocar as som } from '@/dados/som'
import { aberta, chaveDaAula, guardarLicao, pontoDe, revisaoQueFalta, seguinteNaParte, tituloDe, UNIDADES, useLicoes, type Ponto } from '@/dados/trilha'
import type { Partida } from '@/nucleo/guardados'
import { codigo, enderecoLeitura, lerCodigo } from '@/nucleo/referencia'
import type { Capitulo } from '@/nucleo/tipos'
import { lerTrecho, nomeTrecho, textoDoTrecho } from '@/nucleo/trecho'
import { feitasNaTrilha, fiosDe, PONTOS_DE_REFAZER, proximaLicao, situacoes } from '@/nucleo/trilha'
import { BASE, infoVersao } from '@/nucleo/versoes'
import { avisar } from '../Avisos'
import { Botao } from '../Botao'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { pedirCortina } from '../jogo/Cortina'
import { PontosDaPartida } from '../jogo/PontosDaPartida'
import { Navegacao } from '../Navegacao'
import { useUmToqueSo } from '../ordem/gestos'
import { useTitulo } from '../ordem/useTitulo'
import { acabou, confere, daVez, novaAula, responder, saldo, seguir, semAspasSoltas, type Aula as Estado } from './aula'
import { Exercicio } from './Exercicio'
import css from './Licao.module.css'
import { Passagem } from './Passagem'
import { coresDe, pontoFinal, temaDe } from './tema'
import { useCapitulos } from './useCapitulos'

const endereco = (id: string) => `/licao?l=${id}`

/** A lição do endereço. Só abre a que já chegou a vez, ou uma feita. */
export function Licao() {
  const ponto = pontoDe(useSearchParams().get('l'))
  const partidas = useLicoes()
  if (!ponto)
    return (
      <Recado titulo="Não achamos esta lição">
        <p>O endereço pode ter vindo incompleto. Na Trilha estão todas as lições.</p>
        <Botao variante="claro" cheio href="/trilha">
          Ir para a Trilha
        </Botao>
      </Recado>
    )
  if (!partidas) return <Campo cor={temaDe(ponto.parte).cor}>{null}</Campo>
  const feitas = feitasNaTrilha(partidas)
  if (aberta(ponto, feitas)) return <Aula key={ponto.id} ponto={ponto} partidas={partidas} feitas={feitas} />
  const agora = ponto.unidade.licoes[situacoes(ponto.unidade, feitas).indexOf('agora')]
  return (
    <Recado titulo={ponto.licao ? 'Esta lição ainda não abriu' : 'A revisão ainda não abriu'} parte={ponto.parte}>
      <p>{ponto.licao ? 'As lições de cada parte vão em ordem, porque uma continua a outra.' : 'Ela abre com todas as lições desta parte feitas.'} Agora é a vez de {agora.titulo}
        {pontoFinal(agora.titulo)}
      </p>
      <Botao variante="claro" cheio href={endereco(agora.id)}>
        Fazer esta agora
      </Botao>
      <Botao variante="contorno" cheio href="/trilha">
        Ir para a Trilha
      </Botao>
    </Recado>
  )
}

/** O que impede a lição de abrir, e o que fazer. */
function Recado({ titulo, parte, children }: { titulo: string; parte?: number; children: ReactNode }) {
  const h1 = useTitulo()
  return (
    <Campo cor={parte === undefined ? 'jenipapo' : temaDe(parte).cor}>
      <Barra sair="/trilha" rotulo="Voltar à Trilha" titulo="Trilha" />
      <div className={css.recado}>
        <h1 ref={h1} tabIndex={-1}>
          {titulo}
        </h1>
        {children}
      </div>
    </Campo>
  )
}

/** Quem termina e vai embora encontra a lição do começo quando voltar. Ir ler, ou recarregar, não a desfaz. */
function useAoSair(terminou: boolean, id: string, esquecer: () => void) {
  useEffect(() => {
    if (!terminou) return
    return () => {
      const aqui = location.pathname === '/licao' && new URLSearchParams(location.search).get('l') === id
      if (!aqui && !['/ler', '/de-cor'].includes(location.pathname)) esquecer()
    }
  }, [terminou, id, esquecer])
}

type Feitas = ReturnType<typeof feitasNaTrilha>

function Aula({ ponto, partidas, feitas }: { ponto: Ponto; partidas: readonly Partida[]; feitas: Feitas }) {
  const jaFez = feitas.has(ponto.id)
  const [a, mudar, esquecer] = useNaAba<Estado>(chaveDaAula(ponto.id), () => novaAula(ponto, jaFez), (x): x is Estado => confere(x) && x.id === ponto.id)
  const { de, erro, tentar } = useCapitulos(ponto.licao ? [ponto.licao.ref] : ponto.unidade.licoes.map((l) => l.ref))
  const h1 = useTitulo()
  useUmToqueSo()
  useAoSair(a?.etapa === 'fim', ponto.id, esquecer)

  const guardar = (x: Estado, deNovo = false) =>
    void guardarLicao(saldo(x), x.inicio, deNovo).then((ok) => ok === (x.guardou !== false) || mudar((y) => ({ ...y, guardou: ok })))
  useAoAbrir(a, (x) => acabou(x) && guardar(x, true))

  const cor = temaDe(ponto.parte).cor
  if (!a) return <Campo cor={cor}>{null}</Campo>
  if (a.etapa === 'fim') return <Fim a={a} ponto={ponto} partidas={partidas} feitas={feitas} cap={de} h1={h1} />
  if (erro)
    return (
      <Recado titulo="Falta baixar o texto desta lição" parte={ponto.parte}>
        <p role="alert">Ela usa um livro da Bíblia que ainda não está neste aparelho, e a internet não respondeu.{a.etapa !== 'abertura' && ' O seu lugar na lição está guardado.'}</p>
        <Botao variante="claro" cheio onClick={tentar}>
          Tentar de novo
        </Botao>
        <Botao variante="contorno" cheio href="/trilha">
          Ir para a Trilha
        </Botao>
      </Recado>
    )

  /** Conta a partir daqui, e não de quando a tela abriu. */
  const comecar = (etapa: 'ler' | 'fazer') => mudar({ ...a, etapa, inicio: Date.now(), jaFez })
  if (a.etapa === 'abertura') return <Abertura ponto={ponto} fios={feitas.get(ponto.id)?.fios} comecar={comecar} h1={h1} />
  if (!de)
    return (
      <Campo cor={cor}>
        <Barra sair="/trilha" rotulo="Voltar à Trilha" titulo={tituloDe(ponto)} />
        <p className={css.espera} role="status">
          Abrindo o trecho
        </p>
      </Campo>
    )
  if (a.etapa === 'ler' && ponto.licao) return <Ler ponto={ponto} cap={de(ponto.licao.ref)} h1={h1} pronto={() => mudar({ ...a, etapa: 'fazer' })} />
  return (
    <Exercicio
      key={a.passou}
      a={a}
      parte={ponto.parte}
      cap={de(pontoDe(daVez(a).l)!.licao!.ref)}
      h1={h1}
      responder={(certa, vez) => {
        if (a.vez.certa === undefined) som(certa ? 'certo' : 'quase')
        // Quando ele volta no fim da mesma lição, a segunda vez não conta.
        const { l, n, primeira } = daVez(a)
        if (!certa && primeira === undefined) void errou(`licao/${l}/${n}`)
        const nova = responder(a, certa, vez)
        // A mesma lição pode ter terminado em outra aba desde o começo desta.
        if (acabou(nova)) nova.jaFez ||= feitas.has(ponto.id)
        mudar(nova)
        // Guarda no último acerto, e não no botão seguinte: quem sai daqui para ler não perde a lição.
        if (acabou(nova)) guardar(nova)
      }}
      mexer={(vez) => mudar({ ...a, vez: { ...a.vez, ...vez } })}
      seguir={() => {
        const nova = seguir(a)
        if (nova.etapa === 'fim') som('licao')
        mudar(nova)
      }}
    />
  )
}

/** O pano da parte, com o que vem pela frente. */
function Abertura({ ponto, fios, comecar, h1 }: { ponto: Ponto; fios?: number; comecar: (etapa: 'ler' | 'fazer') => void; h1: Ref<HTMLHeadingElement> }) {
  const { licao, unidade, parte, i } = ponto
  return (
    <Campo
      cor={temaDe(parte).cor}
      retorno={
        <div className={css.base}>
          <div>
            {fios && <p>Você já fez {licao ? 'esta lição' : 'esta revisão'}. Fazer de novo vale {PONTOS_DE_REFAZER} pontos{fios < 3 && ' e pode dar mais fios'}.</p>}
            <Botao cheio onClick={() => comecar(licao ? 'ler' : 'fazer')}>
              {licao ? `Ler ${nomeTrecho(lerTrecho(licao.ref)!)}` : 'Começar a revisão'}
            </Botao>
            {fios && licao && (
              <Botao variante="contorno" cheio onClick={() => comecar('fazer')}>
                Ir direto para os exercícios
              </Botao>
            )}
          </div>
        </div>
      }
    >
      <Barra sair="/trilha" rotulo="Voltar à Trilha" titulo={licao ? `Lição ${i + 1} de ${unidade.licoes.length}` : 'Revisão'} />
      <div className={css.abertura}>
        <p className={css.parte}>
          Parte {parte + 1}
          {licao && `, ${unidade.titulo}`}
        </p>
        <h1 ref={h1} tabIndex={-1}>
          {licao?.titulo ?? unidade.titulo}
        </h1>
        <p>{licao?.abertura ?? 'Um pouco de cada lição desta parte, em outra ordem. Se precisar, o trecho de cada exercício está a um toque.'}</p>
      </div>
    </Campo>
  )
}

/** Só o texto da Bíblia e, no fim dele, o caminho para os exercícios. */
function Ler({ ponto, cap, h1, pronto }: { ponto: Ponto; cap: Capitulo; h1: Ref<HTMLHeadingElement>; pronto: () => void }) {
  const { ref, titulo } = ponto.licao!
  return (
    <>
      <main className={css.ler} style={coresDe(ponto.parte)}>
        <div>
          <Barra sair="/trilha" rotulo="Voltar à Trilha" titulo={titulo} />
          <h1 ref={h1} tabIndex={-1}>
            {nomeTrecho(lerTrecho(ref)!)}
          </h1>
          <Passagem cap={cap} trecho={ref} />
          <div className={css.depois}>
            <Botao cheio onClick={pronto}>
              Ir para os exercícios
            </Botao>
            <p className="sub">Texto da {infoVersao(BASE).curto}. Durante os exercícios, dá para voltar ao trecho quando quiser.</p>
          </div>
        </div>
      </main>
      <div data-menu="largo">
        <Navegacao />
      </div>
    </>
  )
}

const FIOS = ['', 'um fio', 'dois fios', 'três fios']

function Fim({ a, ponto, partidas, feitas, cap, h1 }: { a: Estado; ponto: Ponto; partidas: readonly Partida[]; feitas: Feitas; cap?: (ref: string) => Capitulo; h1: Ref<HTMLHeadingElement> }) {
  const { certas, total, pontos } = saldo(a)
  const fios = fiosDe(certas, total)
  const melhor = feitas.get(ponto.id)?.fios ?? 0
  // A que acabou agora entra na conta mesmo antes de o aparelho terminar de guardar.
  const todas = useMemo(() => [...partidas, { jogo: 'licao', modo: ponto.id, pontos, certas, total, em: a.inicio, dia: 0 } as Partida], [partidas, ponto.id, pontos, certas, total, a.inicio])
  const outra = proximaLicao(UNIDADES, todas)
  const proximo = seguinteNaParte(ponto, todas) ?? pontoDe(outra?.licao.id) ?? revisaoQueFalta(feitasNaTrilha(todas))
  const outraParte = proximo && proximo.parte !== ponto.parte
  const tudoCerto = certas === total
  return (
    <Campo cor="jenipapo">
      <div className={css.festa} style={coresDe(ponto.parte)} data-fios={fios} aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className={css.fim}>
        <h1 ref={h1} tabIndex={-1}>
          {tudoCerto ? 'Tudo certo de primeira' : ponto.licao ? 'Lição terminada' : 'Revisão terminada'}
        </h1>
        <p>
          {tudoCerto ? `Foram ${total} exercícios` : certas ? `Você acertou ${certas} de ${total} de primeira` : `Você fez os ${total} exercícios`}
          {a.jaFez ? `, o que dá ${FIOS[fios]}. Fazer de novo valeu` : `, e ${fios === 1 ? 'mais um fio entrou' : `mais ${FIOS[fios]} entraram`} no tecido. Você ganhou`} {pontos} pontos.
        </p>
        {melhor > fios && <p>Na Trilha continuam os {FIOS[melhor]} da sua melhor vez.</p>}
        {a.guardou === false ? <p role="alert">Este aparelho não deixou guardar esta lição. Ela vale só até você fechar o app.</p> : <PontosDaPartida />}
        {ponto.licao && cap && <Levar levar={ponto.licao.levar} cap={cap(ponto.licao.levar)} de={`licao.${ponto.id}`} />}
        <div className={css.acoes}>
          {proximo ? (
            <Botao variante="claro" cheio href={endereco(proximo.id)} onClick={pedirCortina}>
              <span className={css.proxima}>
                {proximo.licao ? 'Próxima lição' : 'Revisão da parte'}
                <small>{outraParte ? `Parte ${proximo.parte + 1}, ${proximo.unidade.titulo}` : (proximo.licao?.titulo ?? proximo.unidade.titulo)}</small>
              </span>
            </Botao>
          ) : (
            <p>Você fez a Trilha inteira. Dá para refazer qualquer lição quando quiser.</p>
          )}
          <Botao variante="contorno" cheio href="/trilha">
            Ver na Trilha
          </Botao>
        </div>
      </div>
    </Campo>
  )
}

/** O versículo para guardar, com o texto da Bíblia do app. */
function Levar({ levar, cap, de }: { levar: string; cap: Capitulo; de: string }) {
  const ref = lerCodigo(levar)!
  const cod = codigo(ref)
  const favorito = useLiveQuery(async () => Boolean(await insistir(() => banco.favoritos.get(cod)).catch(() => undefined)), [cod], false)
  async function mudarFavorito() {
    const sim = !favorito
    if (!(await favoritar([ref], sim))) avisar('Não deu para guardar neste aparelho.')
    else avisar(sim ? 'Guardado nos favoritos' : 'Tirado dos favoritos')
  }
  const texto = semAspasSoltas(textoDoTrecho(cap, lerTrecho(levar)!))
  return (
    <section className={css.levar} aria-labelledby="levar">
      <h2 id="levar">Para guardar</h2>
      <blockquote style={{ '--tam': texto.length > 130 ? '21px' : '25px' } as CSSProperties}>{texto}</blockquote>
      <p>{nomeTrecho(lerTrecho(levar)!)}</p>
      <div>
        <Botao variante="contorno" icone="favorito" aria-pressed={favorito} onClick={mudarFavorito}>
          {favorito ? 'Nos favoritos' : 'Favoritar'}
        </Botao>
        <Botao variante="contorno" icone="agulha" href={`/de-cor?ref=${cod}`}>
          Guardar de cor
        </Botao>
        <Botao variante="contorno" href={enderecoLeitura({ l: ref.l, c: ref.c, de })}>
          Ler o capítulo inteiro
        </Botao>
      </div>
    </section>
  )
}

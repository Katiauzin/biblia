'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { PADRAO, useAjustes } from '@/dados/ajustes'
import { apagarTudo, guardarArquivo, importar, lerArquivo, mesmosAjustes, useUltimoBackup, type Desfazer } from '@/dados/backup'
import { quantosDeCor, refDeCor } from '@/dados/rever'
import { diferencas, juntar, NADA, quantos, type BackupLido, type Mudanca, type Tabela } from '@/nucleo/backup'
import type { Guardado, Partida } from '@/nucleo/guardados'
import { TODAS } from '@/nucleo/missoes'
import type { Revisao } from '@/nucleo/rever'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { avisar } from '../Avisos'
import { Botao } from '../Botao'
import { Folha } from '../Folha'
import { contarDaTroca } from '../versoes/contarDaTroca'
import { voltarAtras } from '../voltarAtras'
import css from './Backup.module.css'
import { conta, dataEHora, listar } from './contas'
import geral from './voce.module.css'

/** Nulo quando não deu para ler. Sem valor enquanto lê. */
type Dados = Guardado | null | undefined

/** Lições e missões ficam guardadas junto das partidas, mas quem vê os números não jogou nada nelas. O prêmio pelas três missões não é uma quarta. */
const DAS_PARTIDAS = {
  licao: (p: Partida) => p.jogo === 'licao',
  missao: (p: Partida) => p.jogo === 'missao' && p.modo !== TODAS,
  jogo: (p: Partida) => p.jogo !== 'licao' && p.jogo !== 'missao',
}

/** Os versículos de cor moram junto do que volta para rever. O que já saiu dessa lista fica guardado, mas não é mais nada para a pessoa. */
const DO_REVER = {
  decor: (r: Revisao) => Boolean(r.decor),
  resto: (r: Revisao) => !r.decor && !r.fora,
}

const resumir = (d: Guardado) =>
  listar([
    conta(d.marcacoes.length, 'marcação', 'marcações'),
    conta(d.favoritos.length, 'favorito', 'favoritos'),
    conta(d.notas.length, 'anotação', 'anotações'),
    conta(quantosDeCor(d.rever), 'versículo de cor', 'versículos de cor'),
    conta(d.leituras.length, 'capítulo lido', 'capítulos lidos'),
    conta(d.posicoes.length, 'lugar onde você parou', 'lugares onde você parou'),
    conta(d.respostas.length, 'resposta no quiz', 'respostas no quiz'),
    conta(d.partidas.filter(DAS_PARTIDAS.licao).length, 'lição', 'lições'),
    conta(d.partidas.filter(DAS_PARTIDAS.jogo).length, 'partida', 'partidas'),
    conta(d.partidas.filter(DAS_PARTIDAS.missao).length, 'missão do dia', 'missões do dia'),
    conta(d.rever.filter(DO_REVER.resto).length, 'item para rever', 'itens para rever'),
    conta(d.fios.length, 'dia com “Ler, pensar e orar”', 'dias com “Ler, pensar e orar”'),
    conta(d.dias.length, 'dia com leitura, lição ou jogo', 'dias com leitura, lição ou jogo'),
    conta(d.planos.length, 'plano de leitura', 'planos de leitura'),
    conta(d.lidosNoPlano.length, 'leitura nos planos', 'leituras nos planos'),
  ])

const comDesfazer = (texto: string, desfazer: Desfazer) => avisar(texto, { rotulo: 'Desfazer', fazer: () => void voltarAtras(desfazer, () => avisar('Voltou a ser como antes')) })

/** Grava uma vez só, por mais toques que o botão receba: o segundo apagaria o que já saiu, e o Desfazer dele não traria nada. A trava só abre de novo se a gravação falhar. */
function useGravar(aoFechar: () => void) {
  const [estado, setEstado] = useState<'gravando' | 'falhou'>()
  const trava = useRef(false)
  async function gravar(f: () => Promise<Desfazer | null>, feito: string) {
    if (trava.current) return
    trava.current = true
    setEstado('gravando')
    try {
      const desfazer = await f()
      aoFechar()
      if (desfazer) comDesfazer(feito, desfazer)
      // Nada mudou. Se o Desfazer de antes ainda está na tela, ele fica.
      else if (!document.querySelector('[data-aviso]')) avisar(feito)
    } catch {
      setEstado('falhou')
      trava.current = false
    }
  }
  return { gravar, gravando: estado === 'gravando', falhou: estado === 'falhou' }
}

export function Backup({ dados }: { dados: Dados }) {
  const arquivo = useRef<HTMLInputElement>(null)
  const [lido, setLido] = useState<BackupLido | null>(null)
  const [erro, setErro] = useState('')

  async function abrir(f?: File) {
    if (!f) return
    try {
      setLido(await lerArquivo(f))
    } catch (e) {
      setErro(e instanceof Error && e.message ? e.message : 'Não deu para abrir este arquivo.')
    }
  }
  const escolher = () => {
    setErro('')
    arquivo.current?.click()
  }

  return (
    <section className={geral.bloco} aria-labelledby="backup">
      <h2 id="backup">Backup</h2>
      <p className={geral.apoio}>O que você guarda fica só neste aparelho. Com um backup, nada se perde se você trocar de aparelho ou limpar o navegador.</p>
      <div className={css.botoes}>
        <FazerBackup dados={dados} />
        <Botao variante="contorno" cheio icone="envia" onClick={escolher}>
          Trazer de um backup
        </Botao>
      </div>
      <input
        ref={arquivo}
        type="file"
        hidden
        aria-label="Arquivo de backup"
        accept=".json,application/json,text/plain,application/octet-stream"
        onChange={(e) => {
          void abrir(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {erro && (
        <Folha titulo="Não deu para usar este arquivo" aoFechar={() => setErro('')}>
          <p>{erro}</p>
          <p className={css.espaco}>Nada mudou no seu aparelho.</p>
          <Botao cheio onClick={escolher}>
            Escolher outro arquivo
          </Botao>
        </Folha>
      )}
      {lido && <Trazer lido={lido} dados={dados ?? NADA} aoFechar={() => setLido(null)} />}
    </section>
  )
}

/** O botão e a data do último backup, que também serve de confirmação. */
function FazerBackup({ dados }: { dados: Dados }) {
  const ultimo = useUltimoBackup()
  async function fazer() {
    if (!dados) return avisar('Não deu para ler o que está guardado neste aparelho.')
    if (!quantos(dados)) return avisar('Ainda não há nada guardado para o backup.')
    const fim = await guardarArquivo(dados)
    if (fim === 'baixado') avisar('Backup baixado. Procure por “grao-a-grao” nos downloads.')
    if (fim === 'enviado') avisar('Backup feito')
  }
  return (
    <div>
      <Botao variante="contorno" cheio icone="baixa" onClick={fazer}>
        Fazer backup
      </Botao>
      <p role="status" className={`sub ${css.ultimo}`}>
        {ultimo ? `Último backup: ${dataEHora(ultimo)}` : dados && 'Ainda não há backup deste aparelho.'}
      </p>
    </div>
  )
}

type Linha = [tabela: Tabela, nome: string, so?: (r: never) => boolean]
const LINHAS: Linha[] = [
  ['marcacoes', 'Marcações'],
  ['favoritos', 'Favoritos'],
  ['notas', 'Anotações'],
  ['leituras', 'Capítulos lidos'],
  ['posicoes', 'Onde você parou'],
]
/** Só aparecem quando o backup traz alguma coisa nelas. */
const LINHAS_QUE_PODEM_FALTAR: Linha[] = [
  ['rever', 'Versículos de cor', DO_REVER.decor],
  ['respostas', 'Respostas no quiz'],
  ['partidas', 'Lições', DAS_PARTIDAS.licao],
  ['partidas', 'Partidas', DAS_PARTIDAS.jogo],
  ['partidas', 'Missões do dia', DAS_PARTIDAS.missao],
  ['rever', 'Para rever', DO_REVER.resto],
  ['fios', 'Ler, pensar e orar'],
  ['dias', 'Dias com leitura, lição ou jogo'],
  ['planos', 'Planos de leitura'],
  ['lidosNoPlano', 'Leituras nos planos'],
]

/** Mostra o que há no backup. Só grava quando a pessoa confirma. */
function Trazer({ lido, dados, aoFechar }: { lido: BackupLido; dados: Guardado; aoFechar: () => void }) {
  const [trocar, setTrocar] = useState(false)
  const { gravar, gravando, falhou } = useGravar(aoFechar)
  const padrao = mesmosAjustes(useAjustes(), PADRAO)
  const { guardado, naoCouberam } = juntar(dados, lido.guardado)
  const mudancas = diferencas(dados, guardado)
  const linhas = [...LINHAS, ...LINHAS_QUE_PODEM_FALTAR].map(([t, nome, so = () => true]) => {
    // Um item que sai da lista de rever também é uma mudança nela.
    const daqui = mudancas.filter((m) => m.tabela === t && [m.antes, m.depois].some((r) => r && so(r as never)))
    // Duas partes do mesmo versículo contam um versículo só, como no resto do app.
    const soma = (rs: unknown[]) => (so === DO_REVER.decor ? quantosDeCor(rs as Revisao[]) : rs.length)
    // E outra parte de um versículo que já está aqui muda esse versículo, não traz um novo.
    const jaTem = (m: Mudanca) => m.antes || (so === DO_REVER.decor && dados.rever.some((r) => r.decor && refDeCor(r.item) === refDeCor(m.chave)))
    const [novas, outras] = [daqui.filter((m) => !jaTem(m)), daqui.filter(jaTem)]
    return { nome, sempre: LINHAS.some(([x]) => x === t), tem: soma((lido.guardado[t] as never[]).filter(so)), novos: soma(novas.map((m) => m.depois)), mudam: soma(outras.map((m) => m.antes ?? m.depois)) }
  })
  const temNovidade = mudancas.length > 0 || (padrao && !mesmosAjustes(lido.ajustes, PADRAO))

  async function trazer(modo: 'juntar' | 'substituir') {
    await gravar(() => importar(lido, modo), modo === 'juntar' ? 'Backup juntado ao que estava aqui' : 'Tudo substituído pelo backup')
    await contarDaTroca()
  }

  if (trocar)
    return (
      <Confirmar key="trocar" titulo="Substituir tudo?" acao="Substituir tudo" dados={dados} gravando={gravando} falhou={falhou} aoConfirmar={() => trazer('substituir')} aoFechar={() => setTrocar(false)}>
        {resumir(dados) && (
          <p>
            Sai deste aparelho: <b>{resumir(dados)}</b>.
          </p>
        )}
        <p>
          Entra só o que está no backup
          {resumir(lido.guardado) && (
            <>
              : <b>{resumir(lido.guardado)}</b>
            </>
          )}
          . Os ajustes também passam a ser os do backup.
        </p>
      </Confirmar>
    )

  return (
    <Folha titulo="Trazer este backup?" aoFechar={aoFechar}>
      <p>{lido.criadoEm ? `Feito em ${dataEHora(lido.criadoEm)}.` : 'A data deste backup não bate com a deste aparelho, mas o conteúdo está certo.'}</p>
      <table className={css.tabela}>
        <thead>
          <tr>
            <td />
            <th scope="col">No backup</th>
            <th scope="col">Novos</th>
            <th scope="col">Mudam</th>
          </tr>
        </thead>
        <tbody>
          {linhas
            .filter((l) => l.sempre || l.tem || l.mudam)
            .map((l) => (
              <tr key={l.nome}>
                <th scope="row">{l.nome}</th>
                <td>{l.tem}</td>
                <td>{l.novos}</td>
                <td>{l.mudam}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <div className={`sub ${css.notas}`}>
        {!temNovidade && !naoCouberam.length && <p>Tudo o que está neste backup já está no aparelho.</p>}
        {mudancas.some((m) => m.antes) && <p>Quando o mesmo item existe nos dois, fica o mais recente. Anotações diferentes ficam juntas, com os dois textos.</p>}
        {temNovidade && <p>{padrao ? 'Tema, letra e outros ajustes do backup também entram.' : 'Seus ajustes de tema e letra ficam como estão.'}</p>}
        {lido.ignorados > 0 && <p>{lido.ignorados === 1 ? '1 item estava com defeito e ficou de fora.' : `${lido.ignorados.toLocaleString('pt-BR')} itens estavam com defeito e ficaram de fora.`}</p>}
        {lido.datasAcertadas > 0 && <p>{lido.datasAcertadas === 1 ? '1 item tem a data errada, mas vale do mesmo jeito.' : `${lido.datasAcertadas.toLocaleString('pt-BR')} itens têm a data errada, mas valem do mesmo jeito.`}</p>}
      </div>
      {naoCouberam.length > 0 && (
        <details className={css.sobra}>
          <summary>{naoCouberam.length === 1 ? '1 anotação não cabe junto com a daqui' : `${naoCouberam.length} anotações não cabem junto com as daqui`}</summary>
          <p className="sub">Fica a que já está no aparelho. A do backup continua no arquivo, e você pode copiar o texto abaixo.</p>
          {naoCouberam.map((n) => (
            <div key={n.ref}>
              <h3>{nomeTrecho(lerTrecho(n.ref)!)}</h3>
              <p tabIndex={0} className={css.texto}>
                {n.texto}
              </p>
            </div>
          ))}
        </details>
      )}
      {falhou && <Falhou />}
      <div className={css.botoes}>
        {temNovidade && (
          <Botao cheio aria-disabled={gravando} onClick={() => trazer('juntar')}>
            {quantos(dados) ? 'Juntar com o que está aqui' : 'Trazer para este aparelho'}
          </Botao>
        )}
        {quantos(dados) > 0 && (
          <Botao variante="texto" cheio onClick={() => setTrocar(true)}>
            Substituir tudo
          </Botao>
        )}
      </div>
    </Folha>
  )
}

const Falhou = () => (
  <p role="alert" className={css.falhou}>
    Não deu para guardar neste aparelho. Nada mudou. Veja se há espaço livre e tente de novo.
  </p>
)

/** Antes de perder qualquer coisa: diz o que some e oferece um backup. */
function Confirmar({
  titulo,
  acao,
  dados,
  gravando,
  falhou,
  children,
  aoConfirmar,
  aoFechar,
}: {
  titulo: string
  acao: string
  dados: Dados
  gravando: boolean
  falhou: boolean
  children: ReactNode
  aoConfirmar: () => void
  aoFechar: () => void
}) {
  // O segundo toque de quem abriu a pergunta com um toque duplo cairia aqui, e apagaria tudo sem ela ser lida.
  const [cedo, setCedo] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setCedo(false), 500)
    return () => clearTimeout(t)
  }, [])
  const parado = cedo || gravando
  return (
    <Folha titulo={titulo} aoFechar={aoFechar}>
      <div className={css.notas}>{children}</div>
      {falhou && <Falhou />}
      <div className={css.botoes}>
        {dados && quantos(dados) > 0 && <FazerBackup dados={dados} />}
        <Botao cheio className={css.perigo} aria-disabled={parado} onClick={() => parado || aoConfirmar()}>
          {acao}
        </Botao>
        <Botao variante="texto" cheio onClick={aoFechar}>
          Voltar
        </Botao>
      </div>
    </Folha>
  )
}

export function ApagarTudo({ dados }: { dados: Dados }) {
  const [aberto, setAberto] = useState(false)
  return (
    <div className={css.apagar}>
      <Botao variante="texto" onClick={() => setAberto(true)}>
        Apagar tudo deste aparelho
      </Botao>
      {aberto && <Apagar dados={dados} aoFechar={() => setAberto(false)} />}
    </div>
  )
}

function Apagar({ dados, aoFechar }: { dados: Dados; aoFechar: () => void }) {
  const { gravar, gravando, falhou } = useGravar(aoFechar)
  const tem = dados ? resumir(dados) : ''
  return (
    <Confirmar titulo="Apagar tudo?" acao="Apagar tudo" dados={dados} gravando={gravando} falhou={falhou} aoConfirmar={() => gravar(apagarTudo, 'Tudo apagado deste aparelho')} aoFechar={aoFechar}>
      {tem && (
        <p>
          Some deste aparelho: <b>{tem}</b>.
        </p>
      )}
      <p>O modo grupo e os jogos pela metade {tem && 'também '}saem, e os ajustes voltam a ser os do começo. A Bíblia continua aqui para ler sem internet.</p>
    </Confirmar>
  )
}

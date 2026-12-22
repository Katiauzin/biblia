'use client'
import { useRef, useState, type ReactNode } from 'react'
import { PADRAO, useAjustes } from '@/dados/ajustes'
import { apagarTudo, guardarArquivo, importar, lerArquivo, mesmosAjustes, useUltimoBackup, type Desfazer } from '@/dados/backup'
import { diferencas, juntar, NADA, quantos, type BackupLido, type Tabela } from '@/nucleo/backup'
import type { Guardado } from '@/nucleo/guardados'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { avisar } from '../Avisos'
import { Botao } from '../Botao'
import { Folha } from '../Folha'
import css from './Backup.module.css'
import { conta, dataEHora, listar } from './contas'
import geral from './voce.module.css'

/** Nulo quando não deu para ler. Sem valor enquanto lê. */
type Dados = Guardado | null | undefined

const resumir = (d: Guardado) =>
  listar([
    conta(d.marcacoes.length, 'marcação', 'marcações'),
    conta(d.favoritos.length, 'favorito', 'favoritos'),
    conta(d.notas.length, 'anotação', 'anotações'),
    conta(d.leituras.length, 'capítulo lido', 'capítulos lidos'),
    conta(d.posicoes.length, 'lugar onde você parou', 'lugares onde você parou'),
    conta(d.respostas.length, 'resposta no quiz', 'respostas no quiz'),
    conta(d.partidas.length, 'partida', 'partidas'),
    conta(d.dias.length, 'dia com leitura ou jogo', 'dias com leitura ou jogo'),
    conta(d.planos.length, 'plano de leitura', 'planos de leitura'),
    conta(d.lidosNoPlano.length, 'leitura nos planos', 'leituras nos planos'),
  ])

const comDesfazer = (texto: string, desfazer: Desfazer) =>
  avisar(texto, {
    rotulo: 'Desfazer',
    fazer: () => void desfazer().then(
      () => avisar('Voltou a ser como antes'),
      () => avisar('Não deu para desfazer.'),
    ),
  })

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

const LINHAS: [Tabela, string][] = [
  ['marcacoes', 'Marcações'],
  ['favoritos', 'Favoritos'],
  ['notas', 'Anotações'],
  ['leituras', 'Capítulos lidos'],
  ['posicoes', 'Onde você parou'],
]
/** Só aparecem quando o backup traz alguma. */
const LINHAS_DOS_JOGOS: [Tabela, string][] = [
  ['respostas', 'Respostas no quiz'],
  ['partidas', 'Partidas'],
  ['dias', 'Dias com leitura ou jogo'],
  ['planos', 'Planos de leitura'],
  ['lidosNoPlano', 'Leituras nos planos'],
]

/** Mostra o que há no backup. Só grava quando a pessoa confirma. */
function Trazer({ lido, dados, aoFechar }: { lido: BackupLido; dados: Guardado; aoFechar: () => void }) {
  const [trocar, setTrocar] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const padrao = mesmosAjustes(useAjustes(), PADRAO)
  const { guardado, naoCouberam } = juntar(dados, lido.guardado)
  const mudancas = diferencas(dados, guardado)
  const novos = (t: Tabela) => mudancas.filter((m) => m.tabela === t && !m.antes).length
  const mudam = (t: Tabela) => mudancas.filter((m) => m.tabela === t && m.antes).length
  const temNovidade = mudancas.length > 0 || (padrao && !mesmosAjustes(lido.ajustes, PADRAO))

  async function trazer(modo: 'juntar' | 'substituir') {
    try {
      const desfazer = await importar(lido, modo)
      aoFechar()
      comDesfazer(modo === 'juntar' ? 'Backup juntado ao que estava aqui' : 'Tudo substituído pelo backup', desfazer)
    } catch {
      setFalhou(true)
    }
  }

  if (trocar)
    return (
      <Confirmar key="trocar" titulo="Substituir tudo?" acao="Substituir tudo" dados={dados} falhou={falhou} aoConfirmar={() => trazer('substituir')} aoFechar={() => setTrocar(false)}>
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
      <p>{lido.criadoEm ? `Feito em ${dataEHora(lido.criadoEm)}.` : 'A data deste backup não está certa, mas o conteúdo está.'}</p>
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
          {[...LINHAS, ...LINHAS_DOS_JOGOS.filter(([t]) => lido.guardado[t].length)].map(([t, nome]) => (
            <tr key={t}>
              <th scope="row">{nome}</th>
              <td>{lido.guardado[t].length}</td>
              <td>{novos(t)}</td>
              <td>{mudam(t)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={`sub ${css.notas}`}>
        {!temNovidade && !naoCouberam.length && <p>Tudo o que está neste backup já está no aparelho.</p>}
        {mudancas.some((m) => m.antes) && <p>Quando o mesmo item existe nos dois, fica o mais recente. Anotações diferentes ficam juntas, com os dois textos.</p>}
        {temNovidade && <p>{padrao ? 'Tema, letra e outros ajustes do backup também entram.' : 'Seus ajustes de tema e letra ficam como estão.'}</p>}
        {lido.ignorados > 0 && <p>{lido.ignorados === 1 ? '1 item estava com defeito e ficou de fora.' : `${lido.ignorados.toLocaleString('pt-BR')} itens estavam com defeito e ficaram de fora.`}</p>}
        {lido.datasAcertadas > 0 && <p>{lido.datasAcertadas === 1 ? '1 item estava com a data errada, que foi acertada.' : `${lido.datasAcertadas.toLocaleString('pt-BR')} itens estavam com a data errada, que foi acertada.`}</p>}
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
          <Botao cheio onClick={() => trazer('juntar')}>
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
  falhou,
  children,
  aoConfirmar,
  aoFechar,
}: {
  titulo: string
  acao: string
  dados: Dados
  falhou: boolean
  children: ReactNode
  aoConfirmar: () => void
  aoFechar: () => void
}) {
  return (
    <Folha titulo={titulo} aoFechar={aoFechar}>
      <div className={css.notas}>{children}</div>
      {falhou && <Falhou />}
      <div className={css.botoes}>
        {dados && quantos(dados) > 0 && <FazerBackup dados={dados} />}
        <Botao cheio className={css.perigo} onClick={aoConfirmar}>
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
  const [falhou, setFalhou] = useState(false)
  const tem = dados ? resumir(dados) : ''

  async function apagar() {
    try {
      const desfazer = await apagarTudo()
      setAberto(false)
      comDesfazer('Tudo apagado deste aparelho', desfazer)
    } catch {
      setFalhou(true)
    }
  }
  return (
    <div className={css.apagar}>
      <Botao variante="texto" onClick={() => setAberto(true)}>
        Apagar tudo deste aparelho
      </Botao>
      {aberto && (
        <Confirmar titulo="Apagar tudo?" acao="Apagar tudo" dados={dados} falhou={falhou} aoConfirmar={apagar} aoFechar={() => setAberto(false)}>
          {tem && (
            <p>
              Some deste aparelho: <b>{tem}</b>.
            </p>
          )}
          <p>Os ajustes voltam a ser os do começo. A Bíblia continua aqui para ler sem internet.</p>
        </Confirmar>
      )}
    </div>
  )
}

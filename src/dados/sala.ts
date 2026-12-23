'use client'
import { useEffect, useSyncExternalStore } from 'react'
import type { Jogo } from '@/nucleo/guardados'
import { acertarRelogio, ateInsistir, ateOlhar, lerLugar, maisVelha, naPartida, pontosDaSala, type Lugar, type Relogio } from '@/nucleo/naSala'
import { FOLGA, lerCodigoDaSala, type Config, type Recusa, type Visao } from '@/nucleo/sala'
import { lerAjustes, mudarAjustes } from './ajustes'
import { copiar, type Envio } from './compartilhar'
import { guardarPartida, marcarVistos } from './jogo'
import { soNaMemoria } from './naAba'

/** A conversa com a sala online: olhar de tempo em tempo, mandar o que a pessoa faz e insistir quando a rede falha. */

const CHAVE = 'graoagrao.sala'
const ENDERECO = '/api/sala'

/** Por que um pedido não deu certo. `rede`: a internet ou o servidor não respondeu. */
export type Falha = Recusa | 'rede'

export interface Estado {
  /** Falso só até o aparelho dizer se a pessoa já estava em uma sala. */
  pronta: boolean
  /** O lugar dela na sala. Nulo na entrada. */
  lugar: Lugar | null
  sala: Visao | null
  rede: 'bem' | 'sem-internet' | 'sem-resposta'
  /** O código que veio no endereço, ou `errado` se não dava para ler. */
  convite?: string
  /** O convite é de uma sala, e a pessoa ainda está em outra. */
  outra?: boolean
  /** Por que ela não está mais na sala. */
  saiuPor?: Falha
  /** A resposta que a pessoa acabou de dar. A tela já mostra que valeu enquanto ela vai para o servidor. */
  envio?: { partida: number; i: number; como: 'indo' | 'de-novo' | 'valeu' | 'tarde' }
  /** Os pontos de cada um antes da resposta que está na tela. */
  antes?: { partida: number; i: number; pontos: Record<string, number> }
  /** O que quem criou acabou de escolher e o servidor ainda não confirmou. */
  config?: Config
  /** Falso quando o aparelho não deixou guardar os pontos. */
  guardou: boolean
}

const VAZIO: Estado = { pronta: false, lugar: null, sala: null, rede: 'bem', guardou: true }
let estado = VAZIO
const ouvintes = new Set<() => void>()
const assinar = (f: () => void) => {
  ouvintes.add(f)
  return () => void ouvintes.delete(f)
}
function trocar(novo: Estado) {
  estado = novo
  ouvintes.forEach((f) => f())
}
const mudar = (parte: Partial<Estado>) => trocar({ ...estado, ...parte })

// O lugar no aparelho.

function lerGuardado(): Lugar | null {
  try {
    return lerLugar(JSON.parse(soNaMemoria.get(CHAVE) ?? localStorage.getItem(CHAVE) ?? 'null'), Date.now())
  } catch {
    return null
  }
}
function guardarLugar(l: Lugar | null) {
  try {
    if (l) localStorage.setItem(CHAVE, JSON.stringify(l))
    else localStorage.removeItem(CHAVE)
    soNaMemoria.delete(CHAVE)
  } catch {
    // Bloqueado ou sem espaço: a pessoa joga, e só não volta se fechar o app.
    if (l) soNaMemoria.set(CHAVE, JSON.stringify(l))
    else soNaMemoria.delete(CHAVE)
  }
}
function mudarLugar(l: Lugar) {
  guardarLugar(l)
  mudar({ lugar: l })
}

// A hora do servidor.

let relogio: Relogio | null = null
const agora = () => Date.now() + (relogio?.desvio ?? 0)
let hora = 0
const ouvintesDaHora = new Set<() => void>()
function bater() {
  hora = agora()
  ouvintesDaHora.forEach((f) => f())
}
const assinarHora = (f: () => void) => {
  ouvintesDaHora.add(f)
  return () => void ouvintesDaHora.delete(f)
}
/** Algo que depende da hora do servidor: quantos segundos faltam, se já passou. A tela só se redesenha quando ele muda. */
export const useHora = <T extends string | number | boolean>(f: (hora: number) => T): T =>
  useSyncExternalStore(
    assinarHora,
    () => f(hora),
    () => f(0),
  )

// Pedidos.

interface Resposta {
  sala?: Visao
  eu?: { id: string; chave: string }
  recusa?: Recusa
}
/** Falha quando a rede não respondeu, ou quando o que respondeu não foi a sala. */
async function pedir(caminho: string, opcoes: RequestInit, ms: number, controle = new AbortController()): Promise<Resposta> {
  const prazo = setTimeout(() => controle.abort(), ms)
  const saiu = Date.now()
  try {
    const r = await fetch(ENDERECO + caminho, { ...opcoes, cache: 'no-store', signal: controle.signal })
    const x = (await r.json()) as Resposta
    if (!x.sala && !x.recusa) throw new Error('A resposta não é da sala')
    if (x.sala) relogio = acertarRelogio(relogio, saiu, Date.now(), x.sala.agora)
    return x
  } finally {
    clearTimeout(prazo)
  }
}
const mandar = (acao: string, corpo: object, ms = 12_000) => pedir('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao, ...corpo }), keepalive: acao === 'sair' }, ms)
const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
/** O servidor está cheio ou falhou por um instante. Vale tentar de novo. */
const passageira = (r?: Recusa) => r === 'devagar' || r === 'sem-servidor'

/** Manda e tenta mais vezes se a rede falhar. Só para o que pode chegar duas vezes sem mudar nada. */
async function insistir(acao: string, corpo: object, vezes = 3): Promise<Resposta | null> {
  for (let k = 1; ; k++) {
    const r = await mandar(acao, corpo).catch(() => null)
    if (r && !passageira(r.recusa)) return r
    if (k === vezes) return r
    await esperar(ateInsistir(k))
  }
}
const eu = (l: Lugar) => ({ codigo: l.codigo, id: l.id, chave: l.chave })

// Olhar a sala.

let ligada = false
let olhando: AbortController | null = null
let proximo: ReturnType<typeof setTimeout> | undefined
let falhas = 0
let sumida = 0
/** A pessoa saiu, e a tela fica como está até a próxima abrir. */
let deSaida = false

function agendar(ms: number) {
  clearTimeout(proximo)
  if (ligada && !deSaida && estado.lugar && !document.hidden) proximo = setTimeout(() => void olhar(), ms)
}
async function olhar() {
  const l = estado.lugar
  // Nunca duas perguntas ao mesmo tempo.
  if (!ligada || deSaida || !l || olhando || document.hidden) return
  const controle = (olhando = new AbortController())
  let r: Resposta | null = null
  try {
    r = await pedir(`?c=${l.codigo}`, {}, 6000, controle)
  } catch {
    // Sem resposta. Conta como falha logo abaixo.
  }
  // Interrompida: a tela fechou, ou outra pergunta já saiu no lugar desta.
  if (olhando !== controle) return
  olhando = null
  if (estado.lugar?.codigo !== l.codigo) return
  if (r?.recusa === 'nao-existe') {
    // Uma sala recém-criada pode demorar um instante para aparecer em outro servidor.
    if (++sumida > 1) return deixar('nao-existe')
    return agendar(1000)
  }
  if (!r?.sala) {
    falhas++
    if (falhas > 1 || !navigator.onLine) mudar({ rede: navigator.onLine ? 'sem-resposta' : 'sem-internet' })
    return agendar(ateInsistir(falhas))
  }
  falhas = sumida = 0
  receber(r.sala)
  agendar(ateOlhar(r.sala.momento, agora()))
}
/** Olha agora, sem esperar a vez: o app voltou à tela ou a internet voltou. */
function acordar() {
  olhando?.abort()
  olhando = null
  clearTimeout(proximo)
  void olhar()
}

// O que muda na tela quando a sala muda.

const vistas = new Set<string>()
const guardadas = new Set<string>()
/** As partidas que esta tela viu correr. Uma que já estava no fim quando a tela abriu pode ter sido guardada antes. */
const corridas = new Set<string>()

function receber(sala: Visao) {
  const l = estado.lugar
  if (deSaida || !l || l.codigo !== sala.codigo) return
  if (estado.rede !== 'bem') mudar({ rede: 'bem' })
  if (maisVelha(sala, estado.sala)) return
  const { fase, i } = sala.momento
  const marca = `${sala.codigo}/${sala.partida}`
  if (fase !== 'fim') corridas.add(marca)
  const lugar = naPartida(l, sala.partida)
  if (lugar !== l) guardarLugar(lugar)
  const antes = fase === 'pergunta' ? { partida: sala.partida, i, pontos: Object.fromEntries(sala.placar.map((x) => [x.id, x.pontos])) } : estado.antes
  mudar({ sala, lugar, antes })
  bater()

  const linha = sala.placar.find((x) => x.id === l.id)
  if (!linha || linha.saiu) return voltar()
  // A página fechou antes de a resposta chegar ao servidor.
  if (fase === 'pergunta' && lugar.respostas[i] !== undefined && !sala.responderam.includes(l.id) && !(estado.envio?.i === i && estado.envio.partida === sala.partida))
    void enviarResposta(sala, i, sala.rodada!.alternativas.indexOf(lugar.respostas[i]))
  const { rodada } = sala
  // O que já caiu aqui não volta logo nos outros jogos. No quiz, isso é a resposta guardada, que a sala não tem.
  if (fase === 'resposta' && rodada && rodada.tipo !== 'quiz' && !vistas.has(rodada.id)) {
    vistas.add(rodada.id)
    void marcarVistos(rodada.tipo satisfies Jogo, [rodada.id.slice(rodada.tipo.length + 1)])
  }
  if (fase === 'fim' && !guardadas.has(marca) && Object.keys(lugar.respostas).length) {
    guardadas.add(marca)
    void guardarPartida({ jogo: 'sala', pontos: pontosDaSala(linha.certas), certas: linha.certas, total: sala.total }, new Date(sala.comecou!), !corridas.has(marca)).then((guardou) => mudar({ guardou }))
  }
}

let voltando = false
/** O servidor diz que ela não está na sala, e ela está: saiu e voltou depressa, e o pedido de sair chegou por último. */
async function voltar() {
  if (voltando) return
  // Saiu por outra aba: aqui também acabou.
  if (lerGuardado()?.saiu) return deixar()
  voltando = true
  const l = estado.lugar!
  const falha = await entrar(l.codigo, l.nome)
  voltando = false
  if (falha && falha !== 'rede') deixar(falha)
}

/** Sai desta sala na tela. O aparelho só esquece o lugar quando ele não serve mais. */
function deixar(saiuPor?: Falha) {
  clearTimeout(proximo)
  olhando?.abort()
  olhando = null
  falhas = sumida = 0
  deSaida = false
  if (saiuPor) guardarLugar(null)
  trocar({ ...VAZIO, pronta: true, saiuPor })
}

/** Já dentro da sala, o código sai do endereço: quem copia a página ou abre um link não leva a sala junto. */
const limparEndereco = () => location.search && location.pathname === '/sala' && history.replaceState({ antes: history.state?.antes }, '', '/sala')

function ligar() {
  ligada = true
  const c = new URLSearchParams(location.search).get('c')
  const convite = c === null ? undefined : (lerCodigoDaSala(c) ?? 'errado')
  const guardado = lerGuardado()
  const lugar = guardado && !guardado.saiu && (!convite || convite === guardado.codigo) ? guardado : null
  if (lugar) limparEndereco()
  // De volta de uma leitura, a sala de antes serve até chegar a de agora, se ela estava parada.
  const serve = lugar?.codigo === estado.sala?.codigo && ['espera', 'fim'].includes(estado.sala?.momento.fase ?? '')
  trocar({ ...VAZIO, pronta: true, lugar, convite: lugar ? undefined : convite, outra: Boolean(!lugar && guardado && !guardado.saiu), sala: serve ? estado.sala : null, guardou: estado.guardou })
  bater()
  const batida = setInterval(bater, 100)
  const olharTela = () => (document.hidden ? parar() : acordar())
  const caiu = () => mudar({ rede: 'sem-internet' })
  const reabriu = (e: PageTransitionEvent) => e.persisted && acordar()
  const parar = () => {
    clearTimeout(proximo)
    olhando?.abort()
    olhando = null
  }
  document.addEventListener('visibilitychange', olharTela)
  addEventListener('pageshow', reabriu)
  addEventListener('online', acordar)
  addEventListener('offline', caiu)
  acordar()
  return () => {
    ligada = false
    clearInterval(batida)
    parar()
    if (deSaida) deixar()
    document.removeEventListener('visibilitychange', olharTela)
    removeEventListener('pageshow', reabriu)
    removeEventListener('online', acordar)
    removeEventListener('offline', caiu)
  }
}

/** A sala desta tela. Enquanto alguma tela usa isto, o aparelho acompanha a sala. */
export function useSala(): Estado {
  useEffect(ligar, [])
  return useSyncExternalStore(
    assinar,
    () => estado,
    () => VAZIO,
  )
}

// O que a pessoa faz.

/** Vale para o mesmo pedido repetido: se a resposta se perder no caminho, o servidor sabe que é a mesma pessoa. */
let chaveNova: string | undefined
const chaveDeAgora = () => (chaveNova ??= typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : undefined)

function chegar(r: Resposta, nome: string, antes?: Lugar | null) {
  const sala = r.sala!
  const lugar: Lugar = { codigo: sala.codigo, ...r.eu!, nome, em: Date.now(), partida: sala.partida, respostas: antes?.partida === sala.partida ? antes.respostas : {} }
  chaveNova = undefined
  mudarAjustes({ apelido: nome })
  guardarLugar(lugar)
  trocar({ ...VAZIO, pronta: true, lugar })
  limparEndereco()
  receber(sala)
  agendar(ateOlhar(sala.momento, agora()))
}
/** Quem entra em outra sala sai da que estava. */
const largar = (l: Lugar | null) => l && !l.saiu && void insistir('sair', eu(l))

export async function criar(nome: string): Promise<Falha | null> {
  const antes = lerGuardado()
  const r = await mandar('criar', { nome, pano: lerAjustes().pano, chave: chaveDeAgora() }).catch(() => null)
  if (!r?.sala) return r?.recusa ?? 'rede'
  largar(antes)
  chegar(r, nome)
  return null
}
export async function entrar(codigo: string, nome: string): Promise<Falha | null> {
  const antes = lerGuardado()
  const mesmo = antes?.codigo === codigo ? antes : null
  const r = await insistir('entrar', { codigo, nome, pano: lerAjustes().pano, ...(mesmo ? { id: mesmo.id, chave: mesmo.chave } : { chave: chaveDeAgora() }) })
  if (!r?.sala) return r?.recusa ?? 'rede'
  if (!mesmo) largar(antes)
  chegar(r, nome, mesmo)
  return null
}
/** Uma olhada em uma sala antes de entrar nela. */
export async function espiar(codigo: string): Promise<Visao | Falha> {
  const r = await pedir(`?c=${codigo}`, {}, 8000).catch(() => null)
  return r?.sala ?? r?.recusa ?? 'rede'
}

let mandarConfig: ReturnType<typeof setTimeout> | undefined
/** Aparece na hora para quem escolheu. Várias escolhas seguidas viram um pedido só. */
export function configurar(config: Config) {
  mudar({ config })
  clearTimeout(mandarConfig)
  mandarConfig = setTimeout(async () => {
    const l = estado.lugar
    if (!l) return
    const r = await insistir('configurar', { ...eu(l), config })
    if (r?.sala) receber(r.sala)
    // Sem rede, a escolha continua na tela e vai junto com Começar.
    if (r && estado.config === config) mudar({ config: undefined })
  }, 400)
}
export async function comecar(): Promise<Falha | null> {
  const l = estado.lugar
  if (!l) return 'nao-existe'
  clearTimeout(mandarConfig)
  const r = await insistir('comecar', { ...eu(l), ...(estado.config && { config: estado.config }) }, 2)
  if (!r?.sala) return r?.recusa ?? 'rede'
  mudar({ config: undefined })
  receber(r.sala)
  agendar(ateOlhar(r.sala.momento, agora()))
  return null
}

export function responder(alternativa: number) {
  const { sala, lugar } = estado
  const { fase, i } = sala?.momento ?? {}
  const texto = sala?.rodada?.alternativas[alternativa]
  if (!lugar || !sala || fase !== 'pergunta' || i === undefined || texto === undefined || lugar.respostas[i] !== undefined) return
  mudarLugar({ ...lugar, respostas: { ...lugar.respostas, [i]: texto } })
  void enviarResposta(sala, i, alternativa)
}
/** Insiste até a resposta valer ou não haver mais tempo. Repetir não muda nada: vale a primeira que chegou. */
async function enviarResposta({ codigo, partida, momento }: Visao, i: number, alternativa: number) {
  const marcar = (como: NonNullable<Estado['envio']>['como']) => estado.lugar?.codigo === codigo && estado.sala?.partida === partida && mudar({ envio: { partida, i, como } })
  marcar('indo')
  for (let k = 1; ; k++) {
    const l = estado.lugar
    if (l?.codigo !== codigo) return
    const r = await mandar('responder', { ...eu(l), partida, i, alternativa }, 6000).catch(() => null)
    if (r?.sala) {
      marcar('valeu')
      receber(r.sala)
      return agendar(ateOlhar(r.sala.momento, agora()))
    }
    if ((r?.recusa && !passageira(r.recusa)) || agora() > momento.ate + FOLGA) return marcar('tarde')
    marcar('de-novo')
    await esperar(ateInsistir(k))
  }
}

/** Quem cuida da sala passa para a próxima antes da hora. O servidor espera a folga de uma resposta que ainda pode chegar. */
export async function seguir(): Promise<Falha | null> {
  const { lugar, sala } = estado
  if (!lugar || sala?.momento.fase !== 'resposta') return null
  const { i, de } = sala.momento
  await esperar(Math.max(0, de + FOLGA + 50 - agora()))
  const r = await insistir('seguir', { ...eu(lugar), i }, 2)
  if (!r?.sala) return r?.recusa ?? 'rede'
  receber(r.sala)
  agendar(ateOlhar(r.sala.momento, agora()))
  return null
}

/** Sai na hora. O aviso para os outros vai por trás, e o lugar fica guardado para o caso de ela voltar com o mesmo código. */
export function sair() {
  const l = estado.lugar
  if (!l) return
  deSaida = true
  guardarLugar({ ...l, saiu: true })
  void insistir('sair', eu(l))
  // Se a outra tela não abrir, sobra a entrada.
  setTimeout(() => deSaida && deixar(), 5000)
}
/** A pessoa não quer o convite. Se estava em outra sala, volta para ela. */
export function voltarAoComeco() {
  limparEndereco()
  const guardado = lerGuardado()
  trocar({ ...VAZIO, pronta: true, lugar: guardado && !guardado.saiu ? guardado : null })
  acordar()
}

export const enderecoDaSala = (codigo: string) => `${location.origin}/sala?c=${codigo}`
/** Abre o compartilhamento do aparelho com o endereço da sala. Onde ele não existe, copia. */
export async function convidar(codigo: string): Promise<Envio> {
  const url = enderecoDaSala(codigo)
  const text = `Vamos jogar no Grão a Grão? Abra o endereço e ponha o seu nome. O código da sala é ${codigo}.`
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text, url })
      return 'enviado'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelado'
    }
  }
  return (await copiar(`${text}\n${url}`)) ? 'copiado' : 'falhou'
}

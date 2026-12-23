import { randomInt, randomUUID } from 'node:crypto'
import BANCO from '../conteudo/salas.json' with { type: 'json' }
import { embaralhar } from '../nucleo/acaso.js'
import { assentar, FOLGA, lerCodigoDaSala, lerConfig, LETRAS, limparNome, MAX_NA_PARTIDA, MAX_PESSOAS, momento, placar, respondeu, TAMANHO_DO_CODIGO, TIPOS, ver, type Config, type Jogador, type Recusa, type Rodada, type Sala, type Tipo } from '../nucleo/sala.js'
import type { Nivel } from '../nucleo/perguntas.js'
import { naMemoria, naVercel, type Cofre } from './cofre.js'

/** Uma pergunta pronta, com a resposta certa sempre em primeiro. Montada por scripts/montar-salas.ts. */
export interface Pronta extends Omit<Rodada, 'certa'> {
  nivel: Nivel
}
const PRONTAS = BANCO as unknown as Pronta[]
const NIVEIS: Nivel[] = ['facil', 'medio', 'dificil']

class Nao extends Error {
  constructor(
    readonly recusa: Recusa,
    readonly status = 400,
  ) {
    super(recusa)
  }
}

/** As rodadas de uma partida: primeiro o que a sala ainda não viu, repartido entre os tipos, da mais fácil para a mais difícil. */
export function sortear({ tipo, nivel, quantas }: Config, usadas: readonly string[], prontas = PRONTAS): Rodada[] {
  const ja = new Set(usadas)
  const fila = (t: Tipo) => {
    const l = embaralhar(prontas.filter((p) => p.tipo === t && (!nivel || t === 'quem' || p.nivel === nivel)))
    return [...l.filter((p) => !ja.has(p.id)), ...l.filter((p) => ja.has(p.id))]
  }
  const filas = embaralhar(tipo ? [tipo] : TIPOS).map(fila)
  const escolhidas: Pronta[] = []
  while (escolhidas.length < quantas && filas.some((f) => f.length)) for (const f of filas) if (escolhidas.length < quantas && f.length) escolhidas.push(f.shift()!)
  return escolhidas
    .sort((a, b) => NIVEIS.indexOf(a.nivel) - NIVEIS.indexOf(b.nivel))
    .map(({ id, tipo, pergunta, texto, dicas, alternativas, explicacao, ref }) => {
      // Verdadeiro sempre à esquerda: a ordem trocada confundiria.
      const ordem = tipo === 'vf' ? ['Verdadeiro', 'Falso'] : embaralhar(alternativas)
      return { id, tipo, pergunta, ...(texto && { texto }), ...(dicas && { dicas }), alternativas: ordem, certa: ordem.indexOf(alternativas[0]), explicacao, ref }
    })
}

const TENTATIVAS = 12
/** De quantas partidas a sala guarda o resumo. */
const RESUMOS = 8
/** Por quanto tempo uma sala lida há pouco serve a quem só olha. */
const FRESCA = 600
/**
 * O que cada endereço da internet pode por minuto neste servidor. Um wi-fi inteiro sai por um endereço só.
 * Quem está jogando pergunta umas 60 vezes por minuto (1 cada) e manda umas 4 ações (5 cada): 80. Assim cabem 500 pessoas de
 * uma igreja. Trezentas criam as 38 salas delas em quatro minutos, e 60 códigos errados por minuto dão e sobram.
 * Já quem procura salas ao acaso, com 20 abertas entre 3,2 milhões de códigos, levaria perto de dois dias para achar uma.
 */
const POR_MINUTO = { pedidos: 40_000, criadas: 10, errados: 60 }

export function criarSalas(cofre: Cofre, relogio: () => number = Date.now) {
  const lidas = new Map<string, { sala: Sala; marca: string; em: number }>()

  const guardarLida = (sala: Sala, marca: string) => {
    if (lidas.size > 500) lidas.clear()
    lidas.set(sala.codigo, { sala, marca, em: relogio() })
  }
  async function ler(codigo: string, fresca = 0) {
    const x = lidas.get(codigo)
    if (x && relogio() - x.em < fresca) return x
    const l = await cofre.ler(codigo)
    if (!l) throw new Nao('nao-existe', 404)
    guardarLida(l.sala, l.marca)
    return l
  }

  type Mudanca = { f: (s: Sala, agora: number) => void | false; chegou: number; ok: (s: Sala) => void; erro: (e: unknown) => void }
  const filas = new Map<string, Mudanca[]>()

  /**
   * Lê, muda e grava. O que chega enquanto uma gravação está em curso espera e vai junto na próxima: oito respostas no
   * mesmo instante viram uma gravação só. Cada uma vale pela hora em que chegou, não pela hora em que foi gravada.
   */
  function mudar(codigo: string, f: Mudanca['f']): Promise<Sala> {
    return new Promise<Sala>((ok, erro) => {
      const m = { f, chegou: relogio(), ok, erro }
      const fila = filas.get(codigo)
      if (fila) return void fila.push(m)
      const nova = [m]
      filas.set(codigo, nova)
      void (async () => {
        while (nova.length) await gravarJuntas(codigo, nova.splice(0))
        filas.delete(codigo)
      })()
    })
  }
  async function gravarJuntas(codigo: string, lote: Mudanca[]): Promise<void> {
    try {
      for (let k = 0; k < TENTATIVAS; k++) {
        // A primeira tentativa aproveita a última leitura: se ela estiver velha, a gravação recusa.
        const { sala, marca } = await ler(codigo, k ? 0 : 60_000)
        const nova = structuredClone(sala)
        const saidas: (() => void)[] = []
        let mudou = false
        let velha = false
        for (const m of lote) {
          const antes = structuredClone(nova)
          try {
            assentar(nova, m.chegou)
            if (m.f(nova, m.chegou) === false) velha = true
            else mudou = true
            saidas.push(() => m.ok(nova))
          } catch (e) {
            Object.assign(nova, antes)
            velha = true
            saidas.push(() => m.erro(e))
          }
        }
        // Uma leitura velha pode recusar o que já vale. Só a nova diz não.
        if (velha && !k) continue
        if (mudou) nova.v++
        const ficou = mudou ? await cofre.gravar(nova, marca) : marca
        if (ficou) {
          if (mudou) guardarLida(nova, ficou)
          return saidas.forEach((s) => s())
        }
        await new Promise((ok) => setTimeout(ok, 20 + randomInt(80)))
      }
      throw new Nao('devagar', 503)
    } catch (e) {
      lote.forEach((m) => m.erro(e))
    }
  }

  const lerPano = (x: unknown) => (typeof x === 'string' && /^[a-z0-9-]{1,24}$/.test(x) ? x : undefined)
  /** O aparelho pode trazer a própria chave: se a resposta se perder no caminho, ele pede de novo e continua sendo a mesma pessoa. */
  const novoJogador = ({ nome, pano, chave }: Record<string, unknown>, desde = 0): Jogador => {
    const limpo = limparNome(nome)
    if (!limpo) throw new Nao('sem-nome')
    return { id: randomUUID().slice(0, 8), chave: typeof chave === 'string' && /^[0-9a-f-]{36}$/.test(chave) ? chave : randomUUID(), nome: limpo, pano: lerPano(pano) ?? 'semente', entrou: relogio(), desde, respostas: {} }
  }
  /** O nome que a pessoa quer ou, se outra já usa, o mesmo com um número. */
  const semRepetir = (nome: string, outros: readonly Jogador[]) => {
    const nomes = new Set(outros.map((x) => x.nome.toLocaleLowerCase('pt-BR')))
    let livre = nome
    for (let n = 2; nomes.has(livre.toLocaleLowerCase('pt-BR')); n++) livre = `${nome} ${n}`
    return livre
  }
  const quem = (s: Sala, p: Record<string, unknown>) => {
    const j = s.jogadores.find((x) => x.id === p.id && x.chave === p.chave)
    if (!j) throw new Nao('nao-e-voce', 403)
    return j
  }
  const daqui = (s: Sala) => s.jogadores.filter((j) => j.saiu === undefined)
  /** Se quem cuidava da sala não está mais nela, passa para a primeira pessoa que está. */
  const passarSala = (s: Sala) => {
    const gente = daqui(s)
    if (gente.length && !gente.some((x) => x.id === s.dono)) s.dono = gente[0].id
  }
  const resposta = (s: Sala, j?: Jogador) => ({ sala: ver(s, relogio()), ...(j && { eu: { id: j.id, chave: j.chave } }) })

  const ACOES: Record<string, (p: Record<string, unknown>) => Promise<object>> = {
    async criar(p) {
      const j = novoJogador(p)
      for (let k = 0; k < TENTATIVAS; k++) {
        const codigo = Array.from({ length: TAMANHO_DO_CODIGO }, () => LETRAS[randomInt(LETRAS.length)]).join('')
        const sala: Sala = { v: 1, codigo, criada: relogio(), dono: j.id, criou: j.id, config: lerConfig(p.config), jogadores: [j], partida: 0, rodadas: [], fins: [], seguiu: {}, usadas: [] }
        const marca = await cofre.gravar(sala)
        if (!marca) continue
        guardarLida(sala, marca)
        return resposta(sala, j)
      }
      throw new Nao('devagar', 503)
    },
    async entrar(p) {
      const codigo = pedirCodigo(p)
      let j: Jogador | undefined
      const s = await mudar(codigo, (s, agora) => {
        // Quem saiu ou perdeu a página volta para o mesmo lugar, com os pontos que tinha.
        const antes = s.jogadores.find((x) => x.chave === p.chave && (p.id === undefined || x.id === p.id))
        const m = momento(s, agora)
        if (antes) {
          j = antes
          // Quem saiu para corrigir o nome, ou trocou de tecido, volta como quer aparecer agora.
          const nome = semRepetir(limparNome(p.nome) || antes.nome, s.jogadores.filter((x) => x !== antes))
          const pano = lerPano(p.pano) ?? antes.pano
          if (antes.saiu === undefined && !antes.longe && nome === antes.nome && pano === antes.pano) return false
          Object.assign(antes, { nome, pano, longe: undefined })
          if (antes.saiu !== undefined && (m.fase === 'pergunta' || m.fase === 'resposta')) antes.desde = Math.max(antes.desde, m.i + 1)
          delete antes.saiu
          return passarSala(s)
        }
        // Quem saiu antes de jogar abre lugar. Quem saiu com pontos continua no placar.
        const ficam = s.jogadores.filter((x) => x.saiu === undefined || respondeu(x))
        if (daqui(s).length >= MAX_PESSOAS || ficam.length >= MAX_NA_PARTIDA) throw new Nao('cheia', 409)
        j = novoJogador(p, m.fase === 'espera' || m.fase === 'contagem' ? 0 : m.i + 1)
        j.nome = semRepetir(j.nome, s.jogadores)
        s.jogadores = [...ficam, j]
        passarSala(s)
      })
      return resposta(s, j)
    },
    async comecar(p) {
      const s = await mudar(pedirCodigo(p), (s, agora) => {
        const j = quem(s, p)
        const { fase } = momento(s, agora)
        if (fase !== 'espera' && fase !== 'fim') return false
        // Qualquer pessoa começa: quem criou pode ter guardado o celular. Mas como vai ser a partida, só quem cuida da sala diz.
        if (daqui(s).length < 2) throw new Nao('faltam-pessoas', 409)
        if (p.config && j.id === s.dono) s.config = lerConfig(p.config)
        const perguntas = s.rodadas.length
        if (fase === 'fim') {
          const certas = placar(s, perguntas).map((l) => [l.id, l.certas] as const)
          const jogaram = new Set(s.jogadores.filter(respondeu).map((x) => x.id))
          const antes = (s.anteriores ?? []).map((a) => ({ ...a, certas: Object.fromEntries(Object.entries(a.certas).filter(([id]) => !jogaram.has(id))) }))
          const esta = { partida: s.partida, comecou: s.comeca!, total: perguntas, certas: Object.fromEntries(certas.filter(([id]) => jogaram.has(id))) }
          s.anteriores = [...antes, esta].filter((a) => Object.keys(a.certas).length).slice(-RESUMOS)
        }
        s.rodadas = sortear(s.config, s.usadas)
        s.usadas = [...new Set([...s.usadas, ...s.rodadas.map((r) => r.id)])].slice(-300)
        s.partida++
        s.comeca = agora
        s.fins = []
        s.seguiu = {}
        // Quem teve mais de uma chance e não respondeu nada deve ter deixado o celular. Quem acabou de tocar em Jogar de novo, não.
        const longe = (x: Jogador) => (x.id !== j.id && !respondeu(x) && perguntas - x.desde > 1) || undefined
        s.jogadores = daqui(s).map((x) => ({ ...x, desde: 0, respostas: {}, longe: longe(x) }))
      })
      return resposta(s)
    },
    async configurar(p) {
      const s = await mudar(pedirCodigo(p), (s, agora) => {
        if (quem(s, p).id !== s.dono) throw new Nao('so-quem-criou', 403)
        const { fase } = momento(s, agora)
        if (fase !== 'espera' && fase !== 'fim') return false
        s.config = lerConfig(p.config)
      })
      return resposta(s)
    },
    async responder(p) {
      const [i, alternativa] = [Number(p.i), Number(p.alternativa)]
      const s = await mudar(pedirCodigo(p), (s, agora) => {
        const j = quem(s, p)
        const m = momento(s, agora)
        const r = s.rodadas[i]
        if (p.partida !== s.partida || !r || !Number.isInteger(alternativa) || !(alternativa in r.alternativas) || i < j.desde) throw new Nao('fora-da-hora', 409)
        // A primeira resposta é a que vale. Mandar de novo, por causa da rede, não muda nada.
        if (j.respostas[i]) return false
        // A folga ainda é a fase da pergunta. Depois dela a certa já está na tela, e nada mais entra.
        if (m.i !== i || m.fase !== 'pergunta') throw new Nao('fora-da-hora', 409)
        j.respostas[i] = [alternativa, Math.min(agora, m.ate)]
      })
      return resposta(s)
    },
    async seguir(p) {
      const s = await mudar(pedirCodigo(p), (s, agora) => {
        if (quem(s, p).id !== s.dono) throw new Nao('so-quem-criou', 403)
        const m = momento(s, agora)
        // Só um instante depois, para a resposta aparecer em todos os aparelhos antes de passar.
        if (m.fase !== 'resposta' || m.i !== p.i || agora - m.de < FOLGA) return false
        s.seguiu[m.i] = agora
      })
      return resposta(s)
    },
    async sair(p) {
      const s = await mudar(pedirCodigo(p), (s, agora) => {
        const j = quem(s, p)
        if (j.saiu !== undefined) return false
        j.saiu = agora
        passarSala(s)
      })
      return resposta(s)
    },
  }
  function pedirCodigo(p: Record<string, unknown>): string {
    const c = lerCodigoDaSala(p.codigo)
    if (!c) throw new Nao('nao-existe', 404)
    return c
  }

  type Uso = { desde: number } & Record<keyof typeof POR_MINUTO, number>
  const usos = new Map<string, Uso>()
  /** O que o endereço de quem pede já gastou neste minuto. Fora da Vercel não vem endereço, e não há limite. */
  function usoDe(r: Request): Uso | undefined {
    const de = r.headers.get('x-real-ip') ?? r.headers.get('x-forwarded-for')?.split(',')[0]
    if (!de) return
    const agora = relogio()
    if (usos.size > 5000) usos.clear()
    let u = usos.get(de)
    if (!u || agora - u.desde > 60_000) usos.set(de, (u = { desde: agora, pedidos: 0, criadas: 0, errados: 0 }))
    return u
  }
  function gastar(u: Uso | undefined, o: keyof typeof POR_MINUTO, peso = 1) {
    if (!u) return
    if (u[o] + peso > POR_MINUTO[o]) throw new Nao('devagar', 429)
    u[o] += peso
  }
  const procuras = new Map<string, Promise<unknown>>()
  /**
   * Quem já errou muitos códigos só alcança as salas que este servidor conhece: quem está jogando no mesmo wi-fi não percebe.
   * O erro conta antes de procurar e é devolvido se a sala existe, para mil pedidos ao mesmo tempo não passarem juntos.
   * Várias pessoas atrás da mesma sala esperam pela mesma leitura: um servidor que acabou de ligar recebe todo mundo de uma vez.
   */
  async function conhecer(u: Uso | undefined, codigo: string): Promise<void> {
    if (!u || lidas.has(codigo)) return
    let procura = procuras.get(codigo)
    if (!procura) {
      gastar(u, 'errados')
      procura = ler(codigo)
        .then(
          () => u.errados--,
          (e: unknown) => {
            // O lugar de guardar falhou: a pessoa não errou nada.
            if (!(e instanceof Nao)) u.errados--
            throw e
          },
        )
        .finally(() => procuras.delete(codigo))
      procuras.set(codigo, procura)
    }
    await procura
  }

  const json = (x: object, status = 200) => Response.json(x, { status, headers: { 'Cache-Control': 'no-store' } })
  const comErros = async (f: () => Promise<object>) => {
    try {
      return json(await f())
    } catch (e) {
      if (e instanceof Nao) return json({ recusa: e.recusa }, e.status)
      console.error('sala', e)
      return json({ recusa: 'sem-servidor' satisfies Recusa }, 500)
    }
  }

  return {
    GET: (r: Request) =>
      comErros(async () => {
        const uso = usoDe(r)
        gastar(uso, 'pedidos')
        const codigo = pedirCodigo({ codigo: new URL(r.url, 'http://x').searchParams.get('c') })
        await conhecer(uso, codigo)
        const { sala } = await ler(codigo, FRESCA)
        return { sala: ver(sala, relogio()) }
      }),
    POST: (r: Request) =>
      comErros(async () => {
        const texto = await r.text()
        if (texto.length > 4000) throw new Nao('pedido-errado', 413)
        let p: Record<string, unknown>
        try {
          p = JSON.parse(texto) as Record<string, unknown>
        } catch {
          throw new Nao('pedido-errado')
        }
        const acao = typeof p?.acao === 'string' && Object.hasOwn(ACOES, p.acao) ? ACOES[p.acao] : undefined
        if (!acao) throw new Nao('pedido-errado')
        const uso = usoDe(r)
        gastar(uso, 'pedidos', 5)
        if (p.acao === 'criar') gastar(uso, 'criadas')
        else await conhecer(uso, pedirCodigo(p))
        return acao(p)
      }),
  }
}

let salas: Promise<ReturnType<typeof criarSalas>> | undefined
/** Na Vercel, sem o lugar de guardar ligado ao projeto, a sala não pode fingir que funciona. */
const abrir = () =>
  (salas ??= (process.env.VERCEL || process.env.BLOB_READ_WRITE_TOKEN ? naVercel() : Promise.resolve(naMemoria())).then((c) => criarSalas(c)))
export const GET = async (r: Request) => (await abrir()).GET(r)
export const POST = async (r: Request) => (await abrir()).POST(r)

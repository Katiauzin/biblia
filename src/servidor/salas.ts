import { randomInt, randomUUID } from 'node:crypto'
import BANCO from '../conteudo/salas.json' with { type: 'json' }
import { embaralhar } from '../nucleo/acaso.js'
import { assentar, FOLGA, lerCodigoDaSala, lerConfig, LETRAS, limparNome, MAX_PESSOAS, momento, TAMANHO_DO_CODIGO, TIPOS, ver, type Config, type Jogador, type Recusa, type Rodada, type Sala, type Tipo } from '../nucleo/sala.js'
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
/** Por quanto tempo uma sala lida há pouco serve a quem só olha. */
const FRESCA = 600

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

  const novoJogador = (nome: unknown, pano: unknown, desde = 0): Jogador => {
    const limpo = limparNome(nome)
    if (!limpo) throw new Nao('sem-nome')
    return { id: randomUUID().slice(0, 8), chave: randomUUID(), nome: limpo, pano: typeof pano === 'string' && /^[a-z0-9-]{1,24}$/.test(pano) ? pano : 'fio', entrou: relogio(), desde, respostas: {} }
  }
  const quem = (s: Sala, p: Record<string, unknown>) => {
    const j = s.jogadores.find((x) => x.id === p.id && x.chave === p.chave)
    if (!j) throw new Nao('nao-e-voce', 403)
    return j
  }
  const daqui = (s: Sala) => s.jogadores.filter((j) => j.saiu === undefined)
  const resposta = (s: Sala, j?: Jogador) => ({ sala: ver(s, relogio()), ...(j && { eu: { id: j.id, chave: j.chave } }) })

  const ACOES: Record<string, (p: Record<string, unknown>) => Promise<object>> = {
    async criar(p) {
      const j = novoJogador(p.nome, p.pano)
      for (let k = 0; k < TENTATIVAS; k++) {
        const codigo = Array.from({ length: TAMANHO_DO_CODIGO }, () => LETRAS[randomInt(LETRAS.length)]).join('')
        const sala: Sala = { v: 1, codigo, criada: relogio(), dono: j.id, config: lerConfig(p.config), jogadores: [j], partida: 0, rodadas: [], fins: [], seguiu: {}, usadas: [] }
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
        const antes = s.jogadores.find((x) => x.id === p.id && x.chave === p.chave)
        const m = momento(s, agora)
        if (antes) {
          j = antes
          if (antes.saiu === undefined) return false
          delete antes.saiu
          if (m.fase === 'pergunta' || m.fase === 'resposta') antes.desde = Math.max(antes.desde, m.i + 1)
          return
        }
        if (daqui(s).length >= MAX_PESSOAS) throw new Nao('cheia', 409)
        j = novoJogador(p.nome, p.pano, m.fase === 'pergunta' || m.fase === 'resposta' ? m.i + 1 : 0)
        const nomes = new Set(s.jogadores.map((x) => x.nome.toLocaleLowerCase('pt-BR')))
        const nome = j.nome
        for (let n = 2; nomes.has(j.nome.toLocaleLowerCase('pt-BR')); n++) j.nome = `${nome} ${n}`
        // Quem saiu antes de jogar abre lugar. Quem saiu com pontos continua no placar.
        s.jogadores = s.jogadores.filter((x) => x.saiu === undefined || Object.keys(x.respostas).length).concat(j)
        if (!s.jogadores.some((x) => x.id === s.dono && x.saiu === undefined)) s.dono = daqui(s)[0].id
      })
      return resposta(s, j)
    },
    async comecar(p) {
      const s = await mudar(pedirCodigo(p), (s, agora) => {
        const j = quem(s, p)
        const { fase } = momento(s, agora)
        if (fase !== 'espera' && fase !== 'fim') return false
        // No fim, qualquer um pode chamar outra: quem criou pode já ter guardado o celular.
        if (fase === 'espera' && j.id !== s.dono) throw new Nao('so-quem-criou', 403)
        if (daqui(s).length < 2) throw new Nao('faltam-pessoas', 409)
        if (p.config) s.config = lerConfig(p.config)
        s.rodadas = sortear(s.config, s.usadas)
        s.usadas = [...new Set([...s.usadas, ...s.rodadas.map((r) => r.id)])].slice(-300)
        s.partida++
        s.comeca = agora
        s.fins = []
        s.seguiu = {}
        s.jogadores = daqui(s).map((x) => ({ ...x, desde: 0, respostas: {} }))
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
        const naHora = m.i === i && m.fase === 'pergunta'
        const quase = m.i === i && m.fase === 'resposta' && agora - m.de < FOLGA
        if (!naHora && !quase) throw new Nao('fora-da-hora', 409)
        j.respostas[i] = [alternativa, naHora ? agora : m.de]
      })
      return resposta(s)
    },
    async seguir(p) {
      const s = await mudar(pedirCodigo(p), (s, agora) => {
        if (quem(s, p).id !== s.dono) throw new Nao('so-quem-criou', 403)
        const m = momento(s, agora)
        // Só depois da folga, para não cortar uma resposta que está chegando.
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
        if (s.dono === j.id) s.dono = daqui(s)[0]?.id ?? s.dono
      })
      return resposta(s)
    },
  }
  function pedirCodigo(p: Record<string, unknown>): string {
    const c = lerCodigoDaSala(p.codigo)
    if (!c) throw new Nao('nao-existe', 404)
    return c
  }

  /** Cada endereço da internet pode tanto por minuto neste servidor. Segura abuso, e não uma casa cheia jogando. */
  const usos = new Map<string, { desde: number; n: number }>()
  function folego(de: string, peso: number) {
    const agora = relogio()
    if (usos.size > 5000) usos.clear()
    const u = usos.get(de)
    if (!u || agora - u.desde > 60_000) return void usos.set(de, { desde: agora, n: peso })
    u.n += peso
    if (u.n > 6000) throw new Nao('devagar', 429)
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
  const origem = (r: Request) => r.headers.get('x-real-ip') ?? r.headers.get('x-forwarded-for')?.split(',')[0] ?? ''

  return {
    GET: (r: Request) =>
      comErros(async () => {
        folego(origem(r), 1)
        const { sala } = await ler(pedirCodigo({ codigo: new URL(r.url, 'http://x').searchParams.get('c') }), FRESCA)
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
        folego(origem(r), p.acao === 'criar' ? 200 : 5)
        return acao(p)
      }),
  }
}

let salas: Promise<ReturnType<typeof criarSalas>> | undefined
/** Na Vercel, sem o lugar de guardar ligado ao projeto, a sala não pode fingir que funciona. */
const medir = (c: Cofre): Cofre => {
  const eu = randomUUID().slice(0, 4)
  const com = async <T>(nome: string, f: () => Promise<T>) => {
    const t = Date.now()
    const r = await f()
    console.log(JSON.stringify({ eu, nome, ms: Date.now() - t, r: r === null || typeof r === 'string' ? r : (r as { marca?: string }).marca }))
    return r
  }
  return { ler: (x) => com('ler', () => c.ler(x)), gravar: (s, m) => com('gravar', () => c.gravar(s, m)) }
}
const abrir = () =>
  (salas ??= (process.env.VERCEL || process.env.BLOB_READ_WRITE_TOKEN ? naVercel() : Promise.resolve(naMemoria())).then((c) => criarSalas(process.env.VERCEL_ENV === 'preview' ? medir(c) : c)))
export const GET = async (r: Request) => (await abrir()).GET(r)
export const POST = async (r: Request) => (await abrir()).POST(r)

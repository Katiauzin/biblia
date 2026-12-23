import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apagarAposentadas, apagarVersao, baixarTudo, carregarCapitulo, carregarLivro, esquecer, livrosGuardados, LivroIndisponivel, temTextoAnterior, TRADUCAO, trazerAntesDeAssumir } from '@/dados/biblia'
import { limparAjustes, PADRAO } from '@/dados/ajustes'
import * as b from '@/dados/banco'
import { tirarDasTelas } from '@/dados/backup'
import { emAndamento } from '@/componentes/inicio/retomar'
import { guardarRascunho, largarRascunho, recuperarRascunhos } from '@/dados/rascunho'
import { faltaContarDaTroca, precisaContarDaTroca, viuATroca } from '@/dados/versaoQueSaiu'
import { acharVerso, textoDe } from '@/nucleo/texto'
import type { FichaExtra } from '@/nucleo/tipos'
import { BASE, EXTRAS, IDS_VERSOES, infoVersao, type IdExtra, type IdVersao } from '@/nucleo/versoes'

/** Cache Storage mínimo, em memória. */
class CacheFalso {
  m = new Map<string, Response>()
  put = vi.fn(async (k: string, r: Response) => void this.m.set(k, r))
  match = async (k: string | Request) => this.m.get(typeof k === 'string' ? k : new URL(k.url).pathname)?.clone()
  delete = async (k: string) => this.m.delete(k)
  keys = async () => [...this.m.keys()].map((k) => new Request(`https://app.teste${k}`))
}
let guardados: Map<string, CacheFalso>
let rede: (url: string) => Promise<Response>
const arquivo = (url: string) => readFileSync(`public${url}`)
/** O lugar de uma versão no aparelho. */
const lugar = (versao: string = TRADUCAO.versao, id: string = BASE) => `biblia-${id}-${versao}`
const RUTE = `/biblia/${BASE}/${TRADUCAO.versao}/RUT.json`

beforeEach(() => {
  esquecer()
  guardados = new Map()
  vi.stubGlobal('caches', {
    open: async (n: string) => guardados.get(n) ?? guardados.set(n, new CacheFalso()).get(n)!,
    keys: async () => [...guardados.keys()],
    delete: async (n: string) => guardados.delete(n),
  })
  rede = async (u) => new Response(arquivo(u))
  vi.stubGlobal('fetch', vi.fn((u: string) => rede(u)))
})

describe('livros no aparelho', () => {
  it('guarda ao abrir e depois lê sem internet', async () => {
    expect((await carregarCapitulo('JHN', 3)).versos).toHaveLength(36)
    esquecer()
    rede = async () => Promise.reject(new TypeError('sem rede'))
    expect((await carregarCapitulo('JHN', 3)).versos).toHaveLength(36)
    await expect(carregarLivro('ACT')).rejects.toBeInstanceOf(LivroIndisponivel)
  })
  it('não guarda página de erro nem arquivo cortado', async () => {
    rede = async () => new Response('<html>erro</html>')
    await expect(carregarLivro('JHN')).rejects.toBeInstanceOf(LivroIndisponivel)
    rede = async (u) => new Response(arquivo(u).subarray(0, 5000))
    await expect(carregarLivro('JHN')).rejects.toBeInstanceOf(LivroIndisponivel)
    expect((await livrosGuardados()).size).toBe(0)
    rede = async (u) => new Response(arquivo(u))
    expect((await carregarLivro('JHN')).id).toBe('JHN')
  })
  it('conserta um livro estragado no aparelho', async () => {
    await carregarLivro('RUT')
    const [c] = guardados.values()
    c.m.set([...c.m.keys()][0], new Response('{}'))
    esquecer()
    expect((await carregarLivro('RUT')).capitulos).toHaveLength(4)
  })
  it('sem espaço para guardar, ainda dá para ler', async () => {
    const c = new CacheFalso()
    c.put.mockRejectedValue(new DOMException('cheio', 'QuotaExceededError'))
    guardados.set(lugar(), c)
    expect((await carregarLivro('RUT')).id).toBe('RUT')
    expect(await baixarTudo(() => {})).toBe('sem-espaco')
  })
  it('a internet cai no meio: não diz pronto, e depois continua de onde parou', async () => {
    let n = 0
    rede = async (u) => (++n > 20 ? Promise.reject(new TypeError('caiu')) : new Response(arquivo(u)))
    const passos: number[] = []
    expect(await baixarTudo((x) => passos.push(x))).toBe('sem-internet')
    const antes = (await livrosGuardados()).size
    expect(antes).toBe(20)
    expect(passos.at(-1)).toBe(20)
    n = -100
    vi.mocked(fetch).mockClear()
    expect(await baixarTudo((x) => passos.push(x))).toBe('pronto')
    expect(fetch).toHaveBeenCalledTimes(46)
    expect((await livrosGuardados()).size).toBe(66)
  })
  it('internet que não responde: desiste depois de um tempo, e o que chegar atrasado fica guardado', async () => {
    vi.useFakeTimers()
    let soltar = () => {}
    rede = (u) => new Promise((ok) => (soltar = () => ok(new Response(arquivo(u)))))
    const pedido = carregarLivro('RUT')
    const falha = expect(pedido).rejects.toBeInstanceOf(LivroIndisponivel)
    await vi.advanceTimersByTimeAsync(15_000)
    await falha
    vi.useRealTimers()
    soltar()
    await vi.waitFor(async () => expect((await livrosGuardados()).size).toBe(1))
    rede = async () => Promise.reject(new TypeError('sem rede'))
    expect((await carregarLivro('RUT')).capitulos).toHaveLength(4)
  })
  it('internet que não responde: usa o livro de uma versão anterior do texto', async () => {
    const velho = new CacheFalso()
    velho.m.set(`/biblia/${BASE}/velha/RUT.json`, new Response(arquivo(RUTE)))
    guardados.set(lugar('velha'), velho)
    vi.useFakeTimers()
    rede = () => new Promise(() => {})
    const pedido = carregarLivro('RUT')
    // Quem já tem o livro não fica 15 segundos olhando uma tela vazia.
    await vi.advanceTimersByTimeAsync(3000)
    vi.useRealTimers()
    expect((await pedido).id).toBe('RUT')
  })
  it('o download inteiro não tem prazo: uma internet lenta chega ao fim', async () => {
    vi.useFakeTimers()
    rede = (u) => new Promise((ok) => setTimeout(ok, 40_000, new Response(arquivo(u))))
    const fim = baixarTudo(() => {})
    await vi.advanceTimersByTimeAsync(40_000 * 20)
    vi.useRealTimers()
    expect(await fim).toBe('pronto')
  })
  it('texto novo: usa o antigo sem internet e só apaga quando o novo está inteiro', async () => {
    const velho = new CacheFalso()
    velho.m.set(`/biblia/${BASE}/velha/RUT.json`, new Response(arquivo(RUTE)))
    guardados.set(lugar('velha'), velho)
    rede = async () => Promise.reject(new TypeError('sem rede'))
    expect((await carregarLivro('RUT')).id).toBe('RUT')
    expect(await temTextoAnterior()).toBe(false)
    for (const l of TRADUCAO.livros) velho.m.set(`/biblia/${BASE}/velha/${l.id}.json`, new Response('{}'))
    expect(await temTextoAnterior()).toBe(true)
    rede = async (u) => new Response(arquivo(u))
    expect(await baixarTudo(() => {})).toBe('pronto')
    expect(await temTextoAnterior()).toBe(false)
    expect([...guardados.keys()]).toEqual([lugar()])
  })
})

describe('várias versões da Bíblia', () => {
  const FICHAS = Object.fromEntries(EXTRAS.map(({ id }) => [id, JSON.parse(readFileSync(`src/conteudo/${id}.json`, 'utf8'))])) as Record<IdExtra, FichaExtra>
  const OUTRA = EXTRAS[0].id
  const pedidos = () => vi.mocked(fetch).mock.calls.map(([u]) => String(u))

  it('sem dizer a versão, o texto é o da principal', async () => {
    expect((await carregarCapitulo('JHN', 3)).versos).toEqual((await carregarCapitulo('JHN', 3, BASE)).versos)
    expect(pedidos()).toEqual([`/biblia/${BASE}/${TRADUCAO.versao}/JHN.json`])
  })
  it('cada versão tem o seu texto e o seu lugar no aparelho', async () => {
    const textos = await Promise.all(IDS_VERSOES.map(async (v) => JSON.stringify((await carregarCapitulo('JHN', 3, v)).versos)))
    expect(new Set(textos).size).toBe(IDS_VERSOES.length)
    expect([...guardados.keys()].sort()).toEqual([lugar(), ...EXTRAS.map(({ id }) => lugar(FICHAS[id].versao, id))].sort())
    esquecer()
    rede = async () => Promise.reject(new TypeError('sem rede'))
    for (const [i, v] of IDS_VERSOES.entries()) expect(JSON.stringify((await carregarCapitulo('JHN', 3, v)).versos)).toBe(textos[i])
  })
  it('quem já tem a principal não a baixa de novo, e baixar outra não mexe nela', async () => {
    expect(await baixarTudo(() => {})).toBe('pronto')
    expect((await livrosGuardados(OUTRA)).size).toBe(0)
    const principal = guardados.get(lugar())!
    const antes = [...principal.m.keys()]
    vi.mocked(fetch).mockClear()
    expect(await baixarTudo(() => {}, undefined, OUTRA)).toBe('pronto')
    expect(pedidos()).toHaveLength(66)
    expect(pedidos().every((u) => u.startsWith(`/biblia/${OUTRA}/`))).toBe(true)
    expect(await baixarTudo(() => {})).toBe('pronto')
    expect(pedidos()).toHaveLength(66)
    expect([...principal.m.keys()]).toEqual(antes)
    expect((await livrosGuardados(OUTRA)).size).toBe(66)
  })
  it('perguntar por uma versão que não está no aparelho não cria nada', async () => {
    expect((await livrosGuardados(OUTRA)).size).toBe(0)
    expect([...guardados.keys()]).toEqual([])
  })
  it('apagar uma versão tira só ela, também da memória', async () => {
    for (const v of IDS_VERSOES) await carregarLivro('RUT', v)
    expect(await apagarVersao(OUTRA)).toBe(true)
    expect([...guardados.keys()].sort()).toEqual(IDS_VERSOES.filter((v) => v !== OUTRA).map((v) => lugar(v === BASE ? TRADUCAO.versao : FICHAS[v as IdExtra].versao, v)).sort())
    rede = async () => Promise.reject(new TypeError('sem rede'))
    await expect(carregarLivro('RUT', OUTRA)).rejects.toBeInstanceOf(LivroIndisponivel)
    for (const v of IDS_VERSOES.filter((v) => v !== OUTRA)) expect((await carregarLivro('RUT', v)).id).toBe('RUT')
  })
  it('uma versão que saiu do app só sai do aparelho com a principal inteira nele, e as que existem ficam, também com o texto de antes', async () => {
    for (const v of IDS_VERSOES) await carregarLivro('RUT', v)
    const ficam = [...guardados.keys(), lugar('velha'), lugar('velha', OUTRA), 'app-v3', 'letras']
    for (const nome of [...ficam, 'biblia-blivre-0123456789', 'biblia-blivre-velha']) if (!guardados.has(nome)) guardados.set(nome, new CacheFalso())
    const todos = [...guardados.keys()]
    await apagarAposentadas()
    expect([...guardados.keys()]).toEqual(todos)
    for (const l of TRADUCAO.livros) await carregarLivro(l.id)
    await apagarAposentadas()
    expect([...guardados.keys()].sort()).toEqual(ficam.sort())
    esquecer()
    rede = async () => Promise.reject(new TypeError('sem rede'))
    for (const v of IDS_VERSOES) expect((await carregarLivro('RUT', v)).id).toBe('RUT')
  })
  it('pedir o texto de uma versão que saiu diz logo que não há, sem ir à internet: a tela fica com a principal', async () => {
    const pedidos = vi.fn(async () => Promise.reject(new TypeError('sem rede')))
    rede = pedidos
    await expect(carregarCapitulo('JHN', 3, 'blivre' as IdVersao)).rejects.toBeInstanceOf(LivroIndisponivel)
    expect(pedidos).not.toHaveBeenCalled()
    expect([...guardados.keys()]).toEqual([])
  })
  it('sem onde guardar, ou com o aparelho recusando, limpar as versões que saíram não quebra', async () => {
    vi.stubGlobal('caches', { keys: () => Promise.reject(new DOMException('', 'SecurityError')) })
    await expect(apagarAposentadas()).resolves.toBeUndefined()
    vi.stubGlobal('caches', undefined)
    await expect(apagarAposentadas()).resolves.toBeUndefined()
  })
  it('o tamanho que a tela diz é o dos arquivos', () => {
    const soma = (bytes: number[]) => Math.round(bytes.reduce((n, b) => n + b, 0) / 1e5) / 10
    expect(infoVersao(BASE).megas).toBe(soma(TRADUCAO.livros.map((l) => l.bytes)))
    for (const { id, megas } of EXTRAS) expect(megas, id).toBe(soma(Object.values(FICHAS[id].bytes)))
  })
})

describe('troca da versão principal', () => {
  const VELHA = 'biblia-blivre-9b93a8a00a'
  const pedidos = () => vi.mocked(fetch).mock.calls.length
  /** O aparelho com tantos livros de uma versão que saiu do app. */
  function comAntiga(quantos: number) {
    const c = new CacheFalso()
    for (const l of TRADUCAO.livros.slice(0, quantos)) c.m.set(`/biblia/blivre/9b93a8a00a/${l.id}.json`, new Response('{}'))
    guardados.set(VELHA, c)
  }

  it('quem tinha a Bíblia inteira recebe a principal inteira antes, e a de antes fica para o app antigo', async () => {
    comAntiga(66)
    await trazerAntesDeAssumir()
    expect((await livrosGuardados()).size).toBe(66)
    expect(guardados.get(VELHA)!.m.size).toBe(66)
    rede = async () => Promise.reject(new TypeError('sem rede'))
    expect((await carregarCapitulo('JHN', 3)).versos).toHaveLength(36)
    // O app novo, já aberto, não baixa de novo.
    vi.mocked(fetch).mockClear()
    expect(await baixarTudo(() => {})).toBe('pronto')
    expect(pedidos()).toBe(0)
  })
  it('a internet cai no meio: falha, nada sai do aparelho, e depois só vem o que falta', async () => {
    comAntiga(66)
    let n = 0
    rede = async (u) => (++n > 20 ? Promise.reject(new TypeError('caiu')) : new Response(arquivo(u)))
    await expect(trazerAntesDeAssumir()).rejects.toThrow('sem-internet')
    expect((await livrosGuardados()).size).toBe(20)
    expect(guardados.get(VELHA)!.m.size).toBe(66)
    n = -100
    vi.mocked(fetch).mockClear()
    await trazerAntesDeAssumir()
    expect(pedidos()).toBe(46)
    expect((await livrosGuardados()).size).toBe(66)
  })
  it('um livro cortado ou uma página de erro também não deixam o app novo assumir', async () => {
    comAntiga(66)
    rede = async (u) => new Response(u.endsWith('/REV.json') ? arquivo(u).subarray(0, 5000) : arquivo(u))
    await expect(trazerAntesDeAssumir()).rejects.toThrow()
  })
  it('sem espaço para a nova inteira: devolve o que ocupou, para a pessoa ainda poder guardar uma anotação', async () => {
    comAntiga(66)
    const cheio = new CacheFalso()
    cheio.put.mockImplementation(async (k, r) => {
      if (cheio.m.size > 18) throw new DOMException('cheio', 'QuotaExceededError')
      cheio.m.set(k, r)
    })
    guardados.set(lugar(), cheio)
    await expect(trazerAntesDeAssumir()).rejects.toThrow('sem-espaco')
    expect([...guardados.keys()]).toEqual([VELHA])
    expect(guardados.get(VELHA)!.m.size).toBe(66)
  })
  it('quem é novo, quem só tinha uma parte e quem já tem o texto anterior da principal não esperam por nenhum livro', async () => {
    await trazerAntesDeAssumir()
    comAntiga(65)
    await trazerAntesDeAssumir()
    comAntiga(66)
    const anterior = new CacheFalso()
    for (const l of TRADUCAO.livros) anterior.m.set(`/biblia/${BASE}/velha/${l.id}.json`, new Response(arquivo(`/biblia/${BASE}/${TRADUCAO.versao}/${l.id}.json`)))
    guardados.set(lugar('velha'), anterior)
    await trazerAntesDeAssumir()
    expect(pedidos()).toBe(0)
  })

  describe('o aviso', () => {
    let armario: Map<string, string>
    const ajustes = (x: object) => armario.set('graoagrao.ajustes', JSON.stringify(x))
    beforeEach(() => {
      armario = new Map()
      vi.stubGlobal('localStorage', { getItem: (k: string) => armario.get(k) ?? null, setItem: (k: string, v: string) => armario.set(k, v) })
    })

    it('quem é novo, ou já lia em uma versão que ficou, não recebe', async () => {
      expect(await precisaContarDaTroca()).toBe(false)
      ajustes({ tema: 'escuro' })
      expect(await precisaContarDaTroca()).toBe(false)
      comAntiga(66)
      for (const versao of IDS_VERSOES) {
        ajustes({ versao })
        expect(await precisaContarDaTroca(), versao).toBe(false)
      }
    })
    it('quem lia na que saiu recebe até fechar, mesmo depois de os ajustes mudarem e os livros dela saírem', async () => {
      ajustes({ versao: 'blivre' })
      expect(await precisaContarDaTroca()).toBe(true)
      ajustes({ versao: BASE })
      expect(await precisaContarDaTroca()).toBe(true)
      viuATroca()
      ajustes({ versao: 'blivre' })
      expect(await precisaContarDaTroca()).toBe(false)
      faltaContarDaTroca()
      expect(await precisaContarDaTroca()).toBe(false)
    })
    it('quem nunca mexeu nos ajustes é reconhecido pelos livros que estão no aparelho', async () => {
      comAntiga(3)
      expect(await precisaContarDaTroca()).toBe(true)
      guardados.delete(VELHA)
      expect(await precisaContarDaTroca()).toBe(true)
    })
    it('com o aparelho recusando tudo, não quebra nem avisa', async () => {
      const nao = () => {
        throw new DOMException('', 'SecurityError')
      }
      vi.stubGlobal('localStorage', { getItem: nao, setItem: nao })
      vi.stubGlobal('caches', { keys: () => Promise.reject(new DOMException('', 'SecurityError')) })
      viuATroca()
      expect(await precisaContarDaTroca()).toBe(false)
    })
  })
})

describe('o que a pessoa guarda', () => {
  const r = (v: number, l = 'JHN', c = 3) => ({ l, c, v })
  beforeEach(() => Promise.all(b.banco.tables.map((t) => t.clear())))

  it('marca, troca a cor e desmarca vários de uma vez', async () => {
    expect(await b.marcar([r(16), r(17)], 'verde')).toBe(true)
    await b.marcar([r(17)], 'azul')
    expect((await b.doCapitulo('JHN', 3)).marcas).toEqual(new Map([[16, 'verde'], [17, 'azul']]))
    await b.marcar([r(16)], null)
    expect((await b.doCapitulo('JHN', 3)).marcas.size).toBe(1)
  })
  it('o iPhone derruba o banco com o app em segundo plano: grava na segunda tentativa, sem dizer que o aparelho não guarda', async () => {
    const cair = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
      throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError')
    })
    expect(await b.marcar([r(16)], 'amarelo')).toBe(true)
    expect(cair).toHaveBeenCalledTimes(2)
    expect(b.naoGuarda()).toBe(false)
    expect((await b.doCapitulo('JHN', 3)).marcas.get(16)).toBe('amarelo')
    cair.mockRestore()
  })
  it('trocar a versão da Bíblia não muda de lugar o que ela marcou, favoritou e anotou', async () => {
    await b.marcar([r(16)], 'verde')
    await b.banco.favoritos.put({ ref: 'JHN.3.17', em: 1 })
    await b.anotar({ l: 'JHN', c: 3, vs: [16, 17, 18] }, 'minha')
    const { marcas, favoritos, notas } = await b.doCapitulo('JHN', 3)
    expect([[...marcas], [...favoritos], notas.map((n) => n.ref)]).toEqual([[[16, 'verde']], [17], ['JHN.3.16-18']])
    // Os três são guardados só com livro, capítulo e versículo, e em toda versão esses números existem e têm texto.
    for (const v of IDS_VERSOES) {
      const { versos } = await carregarCapitulo('JHN', 3, v)
      for (const n of [16, 17, 18]) expect(textoDe(acharVerso({ versos }, n)!).length, `${v} ${n}`).toBeGreaterThan(20)
    }
    const guardado = await Promise.all([b.banco.marcacoes, b.banco.favoritos, b.banco.notas].map((tabela) => tabela.toCollection().first()))
    for (const x of guardado) expect(Object.keys(x!)).not.toContain('versao')
  })
  it('um versículo guardado de cor em uma versão que saiu do app continua, com o passo e o dia de voltar', async () => {
    const saiu = { feito: 4, versao: 'blivre' as IdVersao, de: 0, ate: 14 }
    await b.banco.rever.bulkPut([
      { item: 'decor/JHN.3.16', passo: 2, vence: 20_900, em: 1, decor: saiu },
      { item: 'decor/PSA.23.1', passo: 0, vence: 20_901, em: 2, decor: { feito: 2, versao: EXTRAS[0].id, de: 1, ate: 3 } },
    ])
    // As palavras escolhidas eram contadas no outro texto: agora vale o versículo inteiro.
    const espera = { item: 'decor/JHN.3.16', passo: 2, vence: 20_900, em: 1, decor: { feito: 4, versao: BASE } }
    expect(await b.banco.rever.get('decor/JHN.3.16')).toEqual(espera)
    expect(await b.banco.rever.where('vence').belowOrEqual(20_900).toArray()).toEqual([espera])
    expect((await b.banco.rever.get('decor/PSA.23.1'))!.decor).toEqual({ feito: 2, versao: EXTRAS[0].id, de: 1, ate: 3 })
  })
  it('João 3 não se mistura com João 30, 1 João nem outro capítulo', async () => {
    await b.marcar([r(1, 'PSA', 3), r(1, 'PSA', 30), r(1, '1JN', 3), r(1, 'JHN', 3)], 'rosa')
    expect((await b.doCapitulo('PSA', 3)).marcas.size).toBe(1)
    expect((await b.doCapitulo('JHN', 3)).marcas.size).toBe(1)
  })
  const em316 = { l: 'JHN', c: 3, vs: [16] }
  it('anota um trecho e o capítulo inteiro, cada um com a sua', async () => {
    await b.anotar({ l: 'JHN', c: 3, vs: [18, 16, 17] }, 'trecho')
    await b.anotar(em316, 'versículo')
    await b.anotar({ l: 'JHN', c: 3, vs: [] }, 'capítulo')
    await b.anotar({ l: 'JHN', c: 4, vs: [] }, 'outro capítulo')
    await b.anotar({ l: 'JHN', c: 3, vs: [16, 17, 18] }, 'trecho, de novo')
    const { notas } = await b.doCapitulo('JHN', 3)
    expect(notas.map((n) => [n.ref, n.texto])).toEqual([
      ['JHN.3', 'capítulo'],
      ['JHN.3.16', 'versículo'],
      ['JHN.3.16-18', 'trecho, de novo'],
    ])
    expect(notas[2].trecho.vs).toEqual([16, 17, 18])
  })
  it('anotação mudada em outra aba não se perde: as duas são juntadas', async () => {
    const antes = (await b.anotar(em316, 'começo'))!
    await new Promise((ok) => setTimeout(ok, 5))
    await b.anotar(em316, 'começo, mais a outra aba', antes)
    await new Promise((ok) => setTimeout(ok, 5))
    const fim = await b.anotar(em316, 'começo, mais esta aba', antes)
    expect(fim!.texto).toBe('começo, mais a outra aba\n\ncomeço, mais esta aba')
    expect((await b.banco.notas.get('JHN.3.16'))!.texto).toBe(fim!.texto)
    // apagar o que já mudou em outro lugar também não apaga o de lá
    expect((await b.anotar(em316, '', antes))!.texto).toBe(fim!.texto)
    // e quem estava vendo a versão atual apaga de verdade
    expect((await b.anotar(em316, '', fim!))!.texto).toBe('')
    expect(await b.banco.notas.count()).toBe(0)
  })
  it('a anotação que volta como era fica com a data dela. Se outra aba escreveu nesse meio-tempo, a data é a de agora', async () => {
    const antes = { texto: 'de antes', em: 5000 }
    expect(await b.anotar(em316, antes.texto, b.SEM_NOTA, antes.em)).toEqual(antes)
    expect(await b.banco.notas.get('JHN.3.16')).toEqual({ ref: 'JHN.3.16', ...antes })
    await b.anotar(em316, 'da outra aba')
    const juntas = await b.anotar(em316, antes.texto, b.SEM_NOTA, antes.em)
    expect(juntas!.texto).toBe('da outra aba\n\nde antes')
    expect(juntas!.em).toBeGreaterThan(antes.em)
  })
  it('anotação mudada no mesmo instante em outra aba também é juntada', async () => {
    vi.useFakeTimers({ now: 1000, toFake: ['Date'] })
    const antes = (await b.anotar(em316, 'começo'))!
    await b.anotar(em316, 'da outra aba', antes)
    const fim = await b.anotar(em316, 'desta aba', antes)
    vi.useRealTimers()
    expect(fim!.texto).toBe('da outra aba\n\ndesta aba')
  })
  it('guardar o mesmo texto não muda a data', async () => {
    const antes = (await b.anotar(em316, 'igual'))!
    await new Promise((ok) => setTimeout(ok, 5))
    expect(await b.anotar(em316, ' igual ', antes)).toEqual(antes)
    expect(await b.anotar(em316, 'igual', b.SEM_NOTA)).toEqual(antes)
  })
  it('quando as duas não cabem juntas, nada é cortado nem trocado, e o aparelho não leva a culpa', async () => {
    const [de, daqui] = ['a', 'b'].map((x) => x.repeat(b.NOTA_MAX - 10))
    await b.anotar(em316, de)
    expect(await b.anotar(em316, daqui, b.SEM_NOTA)).toBeNull()
    expect(await b.anotar(em316, 'c'.repeat(b.NOTA_MAX + 1))).toBeNull()
    expect((await b.banco.notas.get('JHN.3.16'))!.texto).toBe(de)
    expect(b.naoGuarda()).toBe(false)
  })
  it('desfazer uma anotação apagada não leva a que foi escrita depois', async () => {
    await b.anotar(em316, 'a primeira')
    const desfazer = await b.apagar('notas', 'JHN.3.16')
    await b.anotar(em316, 'a segunda')
    expect(await desfazer!()).toBe(true)
    expect((await b.banco.notas.get('JHN.3.16'))!.texto).toBe('a segunda\n\na primeira')
    await b.marcar([r(16)], 'azul')
    const outra = await b.apagar('marcacoes', 'JHN.3.16')
    await b.marcar([r(16)], 'rosa')
    expect(await outra!()).toBe(true)
    expect((await b.banco.marcacoes.get('JHN.3.16'))!.cor).toBe('rosa')
  })
  it('favorita e anota; anotação vazia apaga', async () => {
    await b.favoritar([r(16)], true)
    await b.anotar(em316, '  para lembrar  ')
    expect((await b.doCapitulo('JHN', 3)).notas.map((n) => n.texto)).toEqual(['para lembrar'])
    await b.anotar(em316, '   ')
    await b.favoritar([r(16)], false)
    expect(await b.doCapitulo('JHN', 3)).toEqual(b.VAZIO)
  })
  it('apaga e desfaz, com a data de antes', async () => {
    await b.anotar(em316, 'uma ideia')
    const antes = await b.banco.notas.get('JHN.3.16')
    const desfazer = await b.apagar('notas', 'JHN.3.16')
    expect(await b.banco.notas.count()).toBe(0)
    expect(await desfazer!()).toBe(true)
    expect(await b.banco.notas.get('JHN.3.16')).toEqual(antes)
    expect(await b.apagar('notas', 'GEN.1.1')).toBeNull()
  })
  it('lembra a posição de cada livro e a última de todas', async () => {
    vi.useFakeTimers({ now: 1000, toFake: ['Date'] })
    await b.guardarPosicao('JHN', 15, 9)
    vi.setSystemTime(2000)
    await b.guardarPosicao('PSA', 23, 1)
    vi.setSystemTime(3000)
    await b.guardarPosicao('JHN', 16, 2)
    vi.useRealTimers()
    expect(await b.ultimaPosicao()).toMatchObject({ livro: 'JHN', c: 16, v: 2 })
    expect(await b.banco.posicoes.count()).toBe(2)
  })
  it('uma leitura com o relógio adiantado não prende o "Continuar lendo"', async () => {
    vi.useFakeTimers({ now: new Date(2027, 11, 22), toFake: ['Date'] })
    await b.guardarPosicao('GEN', 5, 3)
    vi.setSystemTime(new Date(2026, 11, 22))
    // Sem outra, ela ainda serve para continuar.
    expect(await b.ultimaPosicao()).toMatchObject({ livro: 'GEN' })
    await b.guardarPosicao('PSA', 23, 1)
    vi.setSystemTime(new Date(2026, 11, 23))
    await b.guardarPosicao('JHN', 4, 2)
    expect(await b.ultimaPosicao()).toMatchObject({ livro: 'JHN', c: 4 })
    expect((await emAndamento()).map((r) => r.l)).toEqual(['JHN', 'PSA', 'GEN'])
    vi.useRealTimers()
  })
  it('capítulo lido guarda a primeira data', async () => {
    await b.marcarLido('JHN', 3)
    const um = await b.banco.leituras.get('JHN.3')
    await b.marcarLido('JHN', 3)
    expect(await b.banco.leituras.get('JHN.3')).toEqual(um)
    expect(await b.capitulosLidos('JHN')).toEqual(new Set([3]))
    await b.marcarLido('JHN', 3, false)
    expect((await b.capitulosLidos('JHN')).size).toBe(0)
  })
  it('põe na ordem da Bíblia, não na alfabética', () => {
    const refs = ['REV.1.1', 'JHN.3.16', 'JHN.3.2', 'GEN.50.1', '1CO.1.1', 'ACT.2.1'].map((ref) => ({ ref }))
    expect(refs.sort(b.naOrdem).map((x) => x.ref)).toEqual(['GEN.50.1', 'JHN.3.2', 'JHN.3.16', 'ACT.2.1', '1CO.1.1', 'REV.1.1'])
    // Anotações de capítulo e de trecho entram na mesma ordem.
    const notas = ['ACT.1', 'JHN.3.16', 'JHN.3.2-4,9', 'JHN.3', 'JHN.10.1'].map((ref) => ({ ref }))
    expect(notas.sort(b.naOrdem).map((x) => x.ref)).toEqual(['JHN.3', 'JHN.3.2-4,9', 'JHN.3.16', 'JHN.10.1', 'ACT.1'])
  })
})

/** localStorage em memória. */
class Armario {
  m = new Map<string, string>()
  get length() {
    return this.m.size
  }
  key = (i: number) => [...this.m.keys()][i] ?? null
  getItem = (k: string) => this.m.get(k) ?? null
  setItem = (k: string, v: string) => void this.m.set(k, v)
  removeItem = (k: string) => void this.m.delete(k)
}

describe('rascunho da anotação', () => {
  const trecho = { l: 'JHN', c: 3, vs: [16, 17] }
  const REF = 'JHN.3.16-17'
  let armario: Armario
  /** O cadeado da outra aba só abre quando ela fecha. */
  let fecharAba = () => {}

  /** Outra aba do app, com a memória dela. */
  async function outraAba() {
    vi.resetModules()
    return import('@/dados/rascunho')
  }
  const recuperar = async () => {
    const vistos: { onde: string; sobra?: string }[] = []
    await recuperarRascunhos((x) => vistos.push({ onde: x.trecho.vs.join(), sobra: x.sobra }))
    return vistos
  }
  const pausa = (ms = 0) => new Promise((ok) => setTimeout(ok, ms))
  const nota = async (ref = REF) => (await b.banco.notas.get(ref))?.texto

  beforeEach(async () => {
    armario = new Armario()
    vi.stubGlobal('localStorage', armario)
    const filas = new Map<string, Promise<unknown>>()
    vi.stubGlobal('navigator', {
      locks: {
        request(nome: string, f: () => Promise<unknown>) {
          const vez = (filas.get(nome) ?? Promise.resolve()).then(() => Promise.race([f(), new Promise<void>((ok) => (fecharAba = ok))]))
          filas.set(nome, vez)
          return vez
        },
      },
    })
    await b.banco.notas.clear()
  })

  it('volta depois de a aba fechar no meio, uma vez só', async () => {
    const aba = await outraAba()
    expect(await recuperar()).toEqual([])
    aba.guardarRascunho(trecho, 'quase perdi', b.SEM_NOTA)
    await pausa()
    fecharAba()
    expect(await recuperar()).toEqual([{ onde: '16,17', sobra: undefined }])
    expect(await nota()).toBe('quase perdi')
    expect(armario.length).toBe(0)
    expect(await recuperar()).toEqual([])
  })
  it('não mexe no que outra aba ainda está escrevendo, e cuida disso quando ela fecha', async () => {
    const aba = await outraAba()
    aba.guardarRascunho(trecho, 'ainda escrevendo', b.SEM_NOTA)
    const vistos: string[] = []
    const fim = recuperarRascunhos((x) => vistos.push(x.trecho.l))
    await pausa(30)
    expect([await nota(), armario.length, vistos]).toEqual([undefined, 1, []])
    aba.guardarRascunho(trecho, 'ainda escrevendo, e mais', b.SEM_NOTA)
    fecharAba()
    await fim
    expect([await nota(), armario.length, vistos]).toEqual(['ainda escrevendo, e mais', 0, ['JHN']])
  })
  it('se a outra aba guardou e largou, não há nada para recuperar', async () => {
    const aba = await outraAba()
    aba.guardarRascunho(trecho, 'escrito', b.SEM_NOTA)
    const vistos: string[] = []
    const fim = recuperarRascunhos((x) => vistos.push(x.trecho.l))
    aba.largarRascunho()
    await pausa()
    fecharAba()
    await fim
    expect([await nota(), vistos]).toEqual([undefined, []])
  })
  it('duas abas escrevendo ao mesmo tempo não apagam o rascunho uma da outra', async () => {
    const aba = await outraAba()
    aba.guardarRascunho(trecho, 'de lá', b.SEM_NOTA)
    guardarRascunho({ l: 'PSA', c: 23, vs: [] }, 'daqui', b.SEM_NOTA)
    largarRascunho()
    expect([...armario.m.values()].map((x) => JSON.parse(x).texto)).toEqual(['de lá'])
  })
  it('não ressuscita uma anotação apagada: texto igual ao guardado não é rascunho', async () => {
    const aba = await outraAba()
    const antes = { texto: 'abc', em: 1 }
    aba.guardarRascunho(trecho, 'abc d', antes)
    aba.guardarRascunho(trecho, 'abc ', antes)
    expect(armario.length).toBe(0)
    aba.guardarRascunho(trecho, '  ', antes)
    expect(armario.length).toBe(0)
  })
  it('o que já tinha sido guardado não é anunciado nem muda de data', async () => {
    const aba = await outraAba()
    aba.guardarRascunho(trecho, 'já guardado', b.SEM_NOTA)
    const antes = await b.anotar(trecho, 'já guardado')
    await pausa()
    fecharAba()
    expect(await recuperar()).toEqual([])
    expect(await b.banco.notas.get(REF)).toEqual({ ref: REF, ...antes })
    expect(armario.length).toBe(0)
  })
  it('se não couber junto com a que existe, entrega o texto inteiro e só esquece quando a pessoa copia', async () => {
    const aba = await outraAba()
    const [de, daqui] = ['a', 'b'].map((x) => x.repeat(b.NOTA_MAX - 10))
    await b.anotar(trecho, de)
    aba.guardarRascunho(trecho, daqui, b.SEM_NOTA)
    await pausa()
    fecharAba()
    expect(await recuperar()).toEqual([{ onde: '16,17', sobra: daqui }])
    expect(await nota()).toBe(de)
    expect(armario.length).toBe(1)
    await recuperarRascunhos((x) => x.esquecer())
    expect(armario.length).toBe(0)
  })
  it('se o aparelho não deixar gravar, o rascunho espera', async () => {
    const aba = await outraAba()
    aba.guardarRascunho(trecho, 'espera', b.SEM_NOTA)
    await pausa()
    fecharAba()
    const cheio = () => {
      throw new Error('disco cheio')
    }
    b.banco.notas.hook('creating', cheio)
    expect(await recuperar()).toEqual([])
    b.banco.notas.hook('creating').unsubscribe(cheio)
    expect(armario.length).toBe(1)
    expect(await recuperar()).toHaveLength(1)
    expect(await nota()).toBe('espera')
  })
  it('conhece o rascunho único da versão anterior e joga fora o que estiver estragado', async () => {
    armario.setItem('graoagrao.rascunho', JSON.stringify({ ref: REF, texto: 'antigo', base: b.SEM_NOTA }))
    expect(await recuperar()).toHaveLength(1)
    expect(await nota()).toBe('antigo')
    for (const ruim of ['{"ref":"XXX.1","texto":"x"}', '{', 'null', '{"ref":"JHN.3","texto":5,"base":{"texto":"","em":0}}']) armario.setItem(`graoagrao.rascunho.x.${ruim.length}`, ruim)
    armario.setItem('graoagrao.ajustes', '{}')
    expect(await recuperar()).toEqual([])
    expect([...armario.m.keys()]).toEqual(['graoagrao.ajustes'])
  })
  it('sem localStorage, segue sem rascunho', async () => {
    vi.stubGlobal('localStorage', undefined)
    guardarRascunho(trecho, 'x', b.SEM_NOTA)
    largarRascunho()
    expect(await recuperar()).toEqual([])
  })
  it('apagar tudo leva os rascunhos, e desfazer traz de volta', () => {
    armario.setItem('graoagrao.rascunho.x.JHN.3', 'a')
    armario.setItem('graoagrao.ajustes', '{}')
    const devolver = tirarDasTelas()!
    expect([...armario.m.keys()]).toEqual(['graoagrao.ajustes'])
    devolver()
    expect(armario.getItem('graoagrao.rascunho.x.JHN.3')).toBe('a')
  })
})

describe('ajustes', () => {
  it('valores estranhos voltam ao padrão', () => {
    expect(limparAjustes(null)).toEqual(PADRAO)
    expect(limparAjustes({ tema: 'rosa', letra: 'x', corrido: 'sim', voz: 9 })).toEqual(PADRAO)
    expect(limparAjustes({ tema: 'escuro', letra: 999, corrido: true })).toMatchObject({ tema: 'escuro', letra: 34, corrido: true })
    expect(limparAjustes({ letra: NaN }).letra).toBe(20)
    expect(limparAjustes({ versao: 'arc' }).versao).toBe(BASE)
    for (const versao of IDS_VERSOES) expect(limparAjustes({ versao }).versao).toBe(versao)
  })
  it('quem lia em uma versão que saiu do app passa para a principal, com todos os outros ajustes', () => {
    const antes = { ...PADRAO, tema: 'escuro', letra: 26, tamanho: 'grande', corrido: true, notas: false, animacoes: 'reduzir', voz: 1.25, apelido: 'Ana', sons: false }
    expect(limparAjustes({ ...antes, versao: 'blivre' })).toEqual({ ...antes, versao: BASE })
  })
})

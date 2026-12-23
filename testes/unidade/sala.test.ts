import { describe, expect, it } from 'vitest'
import { CONTAGEM, lerCodigoDaSala, lerConfig, limparNome, lugares, PAUSA, type Visao } from '@/nucleo/sala'
import { forte, naMemoria, type Cofre } from '@/servidor/cofre'
import { criarSalas, sortear } from '@/servidor/salas'
import { montarSalas, comoArquivo } from '../../scripts/montar-salas'
import { readFileSync } from 'node:fs'

type Eu = { id: string; chave: string }
type Fim = { sala: Visao; eu: Eu; recusa?: string }
let hora = 1_800_000_000_000
/** Um servidor de mentira com o relógio na mão do teste. */
function servidor(cofre: Cofre = naMemoria()) {
  const s = criarSalas(cofre, () => hora)
  const pedir = async (acao: string, p: object = {}): Promise<Fim> => (await s.POST(new Request('http://x/api/sala', { method: 'POST', body: JSON.stringify({ acao, ...p }) }))).json() as Promise<Fim>
  const olhar = async (codigo: string): Promise<Visao> => ((await (await s.GET(new Request(`http://x/api/sala?c=${codigo}`))).json()) as Fim).sala
  return { pedir, olhar }
}
async function comDois(config: object = { quantas: 5, segundos: 20 }) {
  hora += 10_000_000
  const s = servidor()
  const a = await s.pedir('criar', { nome: 'Ana', config })
  const codigo = a.sala.codigo
  const b = await s.pedir('entrar', { codigo, nome: 'Beto' })
  return { s, codigo, a: { codigo, ...a.eu }, b: { codigo, ...b.eu } }
}
async function jogando(config?: object) {
  const t = await comDois(config)
  const { sala } = await t.s.pedir('comecar', t.a)
  hora += CONTAGEM
  return { ...t, partida: sala.partida }
}

describe('a sala', () => {
  it('nasce com um código que dá para ditar, e quem entra aparece para todos', async () => {
    const { s, codigo } = await comDois()
    expect(codigo).toMatch(/^[B-Z]{5}$/)
    expect(lerCodigoDaSala(` ${codigo.slice(0, 2).toLowerCase()}-${codigo.slice(2)} `)).toBe(codigo)
    const v = await s.olhar(codigo)
    expect(v.momento.fase).toBe('espera')
    expect(v.placar.map((x) => x.nome)).toEqual(['Ana', 'Beto'])
  })
  it('nunca mostra a chave de ninguém nem a resposta antes da hora', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    const v = JSON.stringify(await s.olhar(codigo))
    expect(v).toContain('"pergunta"')
    for (const segredo of [a.chave, b.chave, '"certa"', 'explicacao']) expect(v).not.toContain(segredo)
    // Nem para quem já respondeu.
    expect(JSON.stringify(await s.pedir('responder', { ...a, partida, i: 0, alternativa: 0 }))).not.toContain('"certa"')
  })
  it('só começa com duas pessoas, e só quem criou começa a primeira', async () => {
    const s = servidor()
    const a = await s.pedir('criar', { nome: 'Ana' })
    const eu = { codigo: a.sala.codigo, ...a.eu }
    expect((await s.pedir('comecar', eu)).recusa).toBe('faltam-pessoas')
    const b = await s.pedir('entrar', { codigo: eu.codigo, nome: 'Ana' })
    expect(b.sala.placar.map((x) => x.nome)).toEqual(['Ana', 'Ana 2'])
    expect((await s.pedir('comecar', { codigo: eu.codigo, ...b.eu })).recusa).toBe('so-quem-criou')
    expect((await s.pedir('comecar', eu)).sala.momento.fase).toBe('contagem')
  })
  it('fecha a rodada quando todos respondem, dá mais pontos a quem acertou logo e segue sozinha', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    // Descobre a certa esperando a rodada acabar em uma cópia do tempo: aqui, os dois tentam alternativas diferentes.
    hora += 2000
    await s.pedir('responder', { ...a, partida, i: 0, alternativa: 0 })
    expect((await s.olhar(codigo)).responderam).toEqual([a.id])
    hora += 3000
    await s.pedir('responder', { ...b, partida, i: 0, alternativa: 1 })
    const v = await s.olhar(codigo)
    expect(v.momento).toMatchObject({ fase: 'resposta', i: 0, de: hora, ate: hora + PAUSA })
    expect(v.revelada!.respostas).toEqual({ [a.id]: 0, [b.id]: 1 })
    const pontos = Object.fromEntries(v.placar.map((x) => [x.id, x.pontos]))
    expect(pontos[a.id]).toBe(v.revelada!.certa === 0 ? 19 : 0)
    expect(pontos[b.id]).toBe(v.revelada!.certa === 1 ? 18 : 0)
    hora += PAUSA
    expect((await s.olhar(codigo)).momento).toMatchObject({ fase: 'pergunta', i: 1 })
  })
  it('quem criou pode seguir antes, e a primeira resposta é a que vale', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    await s.pedir('responder', { ...a, partida, i: 0, alternativa: 0 })
    await s.pedir('responder', { ...a, partida, i: 0, alternativa: 1 })
    await s.pedir('responder', { ...b, partida, i: 0, alternativa: 0 })
    expect((await s.olhar(codigo)).revelada!.respostas[a.id]).toBe(0)
    hora += 2000
    expect((await s.pedir('seguir', { ...b, i: 0 })).recusa).toBe('so-quem-criou')
    expect((await s.pedir('seguir', { ...a, i: 0 })).sala.momento).toMatchObject({ fase: 'pergunta', i: 1, de: hora })
  })
  it('sem resposta, o tempo passa sozinho até o fim e mostra tudo o que caiu', async () => {
    const { s, codigo } = await jogando()
    hora += 5 * (20_000 + PAUSA) + 1
    const v = await s.olhar(codigo)
    expect(v.momento.fase).toBe('fim')
    expect(v.revisao).toHaveLength(5)
    expect(v.revisao!.every((x) => x.explicacao && x.ref)).toBe(true)
  })
  it('um celular guardado não segura a sala: depois de duas sem resposta, ela não espera mais por ele', async () => {
    const { s, codigo, a, partida } = await jogando()
    for (const i of [0, 1]) {
      await s.pedir('responder', { ...a, partida, i, alternativa: 0 })
      expect((await s.olhar(codigo)).momento.fase).toBe('pergunta')
      hora += 20_000 + PAUSA
    }
    await s.pedir('responder', { ...a, partida, i: 2, alternativa: 0 })
    expect((await s.olhar(codigo)).momento).toMatchObject({ fase: 'resposta', i: 2 })
  })
  it('sair e voltar não muda o que já passou nem perde os pontos', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    await s.pedir('responder', { ...a, partida, i: 0, alternativa: 0 })
    hora += 5000
    await s.pedir('responder', { ...b, partida, i: 0, alternativa: 0 })
    const antes = await s.olhar(codigo)
    hora += 1000
    await s.pedir('sair', b)
    await s.pedir('entrar', { ...b, nome: 'Outro nome' })
    const depois = await s.olhar(codigo)
    expect(depois.momento).toEqual(antes.momento)
    expect(depois.placar).toEqual(antes.placar)
  })
  it('quem criou sai, e outra pessoa passa a cuidar da sala', async () => {
    const { s, codigo, a, b } = await comDois()
    await s.pedir('sair', a)
    expect((await s.olhar(codigo)).dono).toBe(b.id)
  })
  it('quem chega no meio joga a partir da próxima e não atrasa a de agora', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    const c = await s.pedir('entrar', { codigo, nome: 'Cida' })
    expect((await s.pedir('responder', { codigo, ...c.eu, partida, i: 0, alternativa: 0 })).recusa).toBe('fora-da-hora')
    await s.pedir('responder', { ...a, partida, i: 0, alternativa: 0 })
    await s.pedir('responder', { ...b, partida, i: 0, alternativa: 0 })
    expect((await s.olhar(codigo)).momento.fase).toBe('resposta')
  })
  it('diz quem pode responder: quem chega no meio só na próxima, e quem chega depois do fim não entra naquela partida', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    const c = await s.pedir('entrar', { codigo, nome: 'Cida' })
    expect(c.sala.jogam).toEqual([a.id, b.id])
    for (const j of [a, b]) await s.pedir('responder', { ...j, partida, i: 0, alternativa: 0 })
    hora += PAUSA
    expect((await s.olhar(codigo)).jogam).toEqual([a.id, b.id, c.eu.id])
    await s.pedir('sair', b)
    expect((await s.olhar(codigo)).jogam).toEqual([a.id, c.eu.id])
    hora += 5 * (20_000 + PAUSA)
    const d = await s.pedir('entrar', { codigo, nome: 'Davi' })
    expect(d.sala.momento.fase).toBe('fim')
    // Quem jogou e saiu continua na partida que jogou.
    expect(d.sala.jogam).toEqual([a.id, b.id, c.eu.id])
    await s.pedir('comecar', { codigo, ...d.eu })
    expect((await s.olhar(codigo)).jogam).toEqual([a.id, c.eu.id, d.eu.id])
  })
  it('a hora em que a partida começou é a mesma para todos, do começo ao fim', async () => {
    const { s, codigo, a } = await comDois()
    expect((await s.olhar(codigo)).comecou).toBeUndefined()
    await s.pedir('comecar', a)
    const comecou = hora
    for (const passou of [0, CONTAGEM, 5 * (20_000 + PAUSA)]) {
      hora += passou
      expect((await s.olhar(codigo)).comecou).toBe(comecou)
    }
  })
  it('entrar de novo porque a resposta se perdeu não cria outra pessoa', async () => {
    const { s, codigo } = await comDois()
    const chave = crypto.randomUUID()
    const c = await s.pedir('entrar', { codigo, nome: 'Cida', chave })
    const outra = await s.pedir('entrar', { codigo, nome: 'Cida', chave })
    expect(outra.eu).toEqual(c.eu)
    expect(outra.sala.placar.map((x) => x.nome)).toEqual(['Ana', 'Beto', 'Cida'])
    // Uma chave que não parece chave não vale: o servidor faz a dele.
    expect((await s.pedir('entrar', { codigo, nome: 'Davi', chave: '1' })).eu.chave).toHaveLength(36)
  })
  it('recusa a nona pessoa, chave errada, código errado e resposta fora da hora', async () => {
    const { s, codigo, a, partida } = await jogando()
    for (let i = 3; i <= 8; i++) expect((await s.pedir('entrar', { codigo, nome: `P${i}` })).recusa).toBeUndefined()
    expect((await s.pedir('entrar', { codigo, nome: 'P9' })).recusa).toBe('cheia')
    expect((await s.pedir('responder', { ...a, chave: 'x', partida, i: 0, alternativa: 0 })).recusa).toBe('nao-e-voce')
    expect((await s.pedir('entrar', { codigo: 'BBBBB', nome: 'Z' })).recusa).toBe('nao-existe')
    expect((await s.pedir('responder', { ...a, partida: partida + 1, i: 0, alternativa: 0 })).recusa).toBe('fora-da-hora')
    expect((await s.pedir('responder', { ...a, partida, i: 0, alternativa: 9 })).recusa).toBe('fora-da-hora')
    expect((await s.pedir('__proto__')).recusa).toBe('pedido-errado')
  })
  it('uma resposta que saiu a tempo e chegou um pouco depois ainda vale', async () => {
    const { s, codigo, a, partida } = await jogando()
    hora += 20_700
    await s.pedir('responder', { ...a, partida, i: 0, alternativa: 0 })
    expect((await s.olhar(codigo)).revelada!.respostas).toEqual({ [a.id]: 0 })
  })
  it('jogar de novo zera o placar e traz perguntas que a sala não viu', async () => {
    const { s, codigo, b } = await jogando()
    hora += 5 * (20_000 + PAUSA) + 1
    const antes = (await s.olhar(codigo)).revisao!.map((x) => x.pergunta + x.resposta + x.ref)
    await s.pedir('comecar', b)
    hora += CONTAGEM + 5 * (20_000 + PAUSA) + 1
    const v = await s.olhar(codigo)
    expect(v.partida).toBe(2)
    for (const x of v.revisao!) expect(antes).not.toContain(x.pergunta + x.resposta + x.ref)
  })
})

describe('dois servidores com a mesma sala', () => {
  it('oito respostas ao mesmo tempo entram todas', async () => {
    const cofre = naMemoria()
    // Demora de rede, para as gravações se atropelarem de verdade.
    const lento: Cofre = {
      ler: async (c) => (await new Promise((ok) => setTimeout(ok, 3)), cofre.ler(c)),
      gravar: async (x, m) => (await new Promise((ok) => setTimeout(ok, 3)), cofre.gravar(x, m)),
    }
    hora += 10_000_000
    const [s1, s2] = [servidor(lento), servidor(lento)]
    const a = await s1.pedir('criar', { nome: 'P1' })
    const { codigo } = a.sala
    const outros = await Promise.all(Array.from({ length: 7 }, (_, i) => (i % 2 ? s1 : s2).pedir('entrar', { codigo, nome: `P${i + 2}` })))
    const todos = [a, ...outros].map((x) => ({ codigo, ...x.eu }))
    expect(new Set(todos.map((x) => x.id)).size).toBe(8)
    const { sala } = await s2.pedir('comecar', todos[0])
    hora += CONTAGEM
    await Promise.all(todos.map((t, k) => (k % 2 ? s1 : s2).pedir('responder', { ...t, partida: sala.partida, i: 0, alternativa: k % 2 })))
    hora += 1000
    const v = await s1.olhar(codigo)
    expect(v.momento.fase).toBe('resposta')
    expect(Object.keys(v.revelada!.respostas)).toHaveLength(8)
  })
})

it('a marca lida serve para gravar, mesmo quando vem com W/ na frente', () => {
  expect(forte('W/"abc"')).toBe('"abc"')
  expect(forte('"abc"')).toBe('"abc"')
})

describe('o que a pessoa escreve', () => {
  it('nome: tira o que não se vê, junta espaços e corta sem partir figurinha', () => {
    expect(limparNome('  Ana\u202e \n Lúcia  ')).toBe('Ana Lúcia')
    expect(limparNome('👨‍👩‍👧'.repeat(18))).toBe('👨‍👩‍👧'.repeat(16))
    for (const nada of ['\u200b \u202e', '\u200d\u200d', '   ']) expect(limparNome(nada)).toBe('')
    expect(limparNome(12)).toBe('')
  })
  it('ajustes estranhos viram os de sempre', () => {
    expect(lerConfig({ quantas: 999, segundos: -1, tipo: 'x', nivel: 'facil' })).toEqual({ nivel: 'facil', quantas: 10, segundos: 20 })
    expect(lerConfig(null)).toEqual({ quantas: 10, segundos: 20 })
  })
  it('empate divide o lugar', () => expect(lugares([{ pontos: 30 }, { pontos: 20 }, { pontos: 20 }, { pontos: 5 }])).toEqual([1, 2, 2, 4]))
})

describe('as perguntas prontas', () => {
  it('estão em dia com o conteúdo dos jogos (npm run salas)', () => expect(readFileSync('src/conteudo/salas.json', 'utf8')).toBe(comoArquivo(montarSalas())))
  it('mistura traz de todos os tipos que existem, sem repetir, da mais fácil para a mais difícil', () => {
    const r = sortear({ quantas: 15, segundos: 20 }, [])
    expect(new Set(r.map((x) => x.id)).size).toBe(15)
    expect(new Set(r.map((x) => x.tipo)).size).toBe(new Set(montarSalas().map((x) => x.tipo)).size)
    for (const x of r) expect(x.alternativas[x.certa]).toBeTruthy()
  })
})

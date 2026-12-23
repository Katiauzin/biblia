import { describe, expect, it } from 'vitest'
import { CONTAGEM, FOLGA, lerCodigoDaSala, lerConfig, limparNome, lugares, MAX_NA_PARTIDA, PAUSA, type RodadaNoAr, type Visao } from '@/nucleo/sala'
import { forte, naMemoria, type Cofre } from '@/servidor/cofre'
import { criarSalas, sortear, type Pronta } from '@/servidor/salas'
import { montarSalas, comoArquivo } from '../../scripts/montar-salas'
import { readFileSync } from 'node:fs'

type Eu = { id: string; chave: string }
type Fim = { sala: Visao; eu: Eu; recusa?: string }
let hora = 1_800_000_000_000
/** Um servidor de mentira com o relógio na mão do teste. */
function servidor(cofre: Cofre = naMemoria()) {
  const s = criarSalas(cofre, () => hora)
  const headers = (de?: string): Record<string, string> => (de ? { 'x-real-ip': de } : {})
  const pedir = async (acao: string, p: object = {}, de?: string): Promise<Fim> => (await s.POST(new Request('http://x/api/sala', { method: 'POST', headers: headers(de), body: JSON.stringify({ acao, ...p }) }))).json() as Promise<Fim>
  const buscar = async (codigo: string, de?: string): Promise<Fim> => (await s.GET(new Request(`http://x/api/sala?c=${codigo}`, { headers: headers(de) }))).json() as Promise<Fim>
  const olhar = async (codigo: string): Promise<Visao> => (await buscar(codigo)).sala
  return { pedir, buscar, olhar }
}
const PRONTAS = JSON.parse(readFileSync('src/conteudo/salas.json', 'utf8')) as Pronta[]
/** A alternativa certa da pergunta que está no ar. O servidor não diz: aqui ela sai do conteúdo. */
function certaDe(r: RodadaNoAr): number {
  const q = PRONTAS.find((p) => p.tipo === r.tipo && p.pergunta === r.pergunta && p.texto === r.texto && String(p.dicas) === String(r.dicas) && [...p.alternativas].sort().join() === [...r.alternativas].sort().join())!
  return r.alternativas.indexOf(q.alternativas[0])
}
/** Uma pergunta de 20 segundos que alguém deixou passar: o tempo, a folga de quem respondeu no fim e a resposta na tela. */
const PASSA = 20_000 + FOLGA + PAUSA
/** Deixa o tempo correr até a próxima pergunta, ou até o fim. */
async function passar(s: ReturnType<typeof servidor>, codigo: string) {
  const { i } = (await s.olhar(codigo)).momento
  for (let m; (m = (await s.olhar(codigo)).momento).i === i && m.fase !== 'fim'; ) hora += 100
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
  it('só começa com duas pessoas, e qualquer uma delas pode começar', async () => {
    const s = servidor()
    const a = await s.pedir('criar', { nome: 'Ana' })
    const eu = { codigo: a.sala.codigo, ...a.eu }
    expect((await s.pedir('comecar', eu)).recusa).toBe('faltam-pessoas')
    const b = await s.pedir('entrar', { codigo: eu.codigo, nome: 'Ana' })
    expect(b.sala.placar.map((x) => x.nome)).toEqual(['Ana', 'Ana 2'])
    expect((await s.pedir('comecar', { codigo: eu.codigo, ...b.eu })).sala.momento.fase).toBe('contagem')
  })
  it('quem não cuida da sala não muda os ajustes, nem ao começar, nem ao jogar de novo', async () => {
    const { s, a, b } = await comDois()
    const minha = { quantas: 15, segundos: 15, tipo: 'vf' }
    expect((await s.pedir('configurar', { ...b, config: minha })).recusa).toBe('so-quem-criou')
    expect((await s.pedir('comecar', { ...b, config: minha })).sala.config).toEqual({ quantas: 5, segundos: 20 })
    hora += CONTAGEM + 5 * PASSA + 1
    expect((await s.pedir('comecar', { ...b, config: minha })).sala.config).toEqual({ quantas: 5, segundos: 20 })
    hora += CONTAGEM + 5 * PASSA + 1
    expect((await s.pedir('comecar', { ...a, config: minha })).sala.config).toEqual(minha)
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
    hora += 5 * PASSA - 1
    expect((await s.olhar(codigo)).momento.fase).toBe('resposta')
    hora += 2
    const v = await s.olhar(codigo)
    expect(v.momento.fase).toBe('fim')
    expect(v.revisao).toHaveLength(5)
    expect(v.revisao!.every((x) => x.explicacao && x.ref)).toBe(true)
  })
  it('no fim, diz quem respondeu a tempo cada pergunta', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    await s.pedir('responder', { ...a, partida, i: 0, alternativa: 0 })
    // A de Beto só chega com a resposta já na tela: não vale, e o fim não pode dizer que valeu.
    hora += PASSA - PAUSA
    expect((await s.pedir('responder', { ...b, partida, i: 0, alternativa: 0 })).recusa).toBe('fora-da-hora')
    hora += PAUSA
    for (const e of [a, b]) await s.pedir('responder', { ...e, partida, i: 1, alternativa: 0 })
    hora += 5 * PASSA
    const v = await s.olhar(codigo)
    expect(v.momento.fase).toBe('fim')
    expect(v.revisao!.map((x) => x.responderam)).toEqual([[a.id], [a.id, b.id], [], [], []])
  })
  it('quem deixou passar duas perguntas segura a próxima só até a metade do tempo', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    for (const i of [0, 1]) {
      await s.pedir('responder', { ...a, partida, i, alternativa: 0 })
      expect((await s.olhar(codigo)).momento.fase).toBe('pergunta')
      hora += PASSA
    }
    hora += 2000
    await s.pedir('responder', { ...a, partida, i: 2, alternativa: 0 })
    hora += 7999
    expect((await s.olhar(codigo)).momento).toMatchObject({ fase: 'pergunta', i: 2 })
    hora += 1
    // Fechou com tempo no relógio: a tela não pode dizer que o tempo acabou.
    expect((await s.olhar(codigo)).momento).toMatchObject({ fase: 'resposta', i: 2, de: hora, cedo: true })
    hora += PAUSA + 5000
    // Se ela responde antes da metade, conta, e a próxima espera por ela o tempo inteiro.
    await s.pedir('responder', { ...b, partida, i: 3, alternativa: 0 })
    await s.pedir('responder', { ...a, partida, i: 3, alternativa: 0 })
    expect((await s.olhar(codigo)).momento).toMatchObject({ fase: 'resposta', i: 3, de: hora })
    hora += PAUSA + 3000
    await s.pedir('responder', { ...a, partida, i: 4, alternativa: 0 })
    hora += 16_000
    expect((await s.olhar(codigo)).momento).toMatchObject({ fase: 'pergunta', i: 4 })
  })
  it('depois da metade, a pergunta fecha com a resposta de quem ainda joga, sem esperar quem parou de responder', async () => {
    const { s, codigo, a, partida } = await jogando()
    for (const i of [0, 1]) {
      await s.pedir('responder', { ...a, partida, i, alternativa: 0 })
      hora += PASSA
    }
    hora += 13_000
    await s.pedir('responder', { ...a, partida, i: 2, alternativa: 0 })
    expect((await s.olhar(codigo)).momento).toMatchObject({ fase: 'resposta', i: 2, de: hora, cedo: true })
  })
  it('se ninguém está respondendo, ninguém é apressado: o tempo é inteiro para todos', async () => {
    const { s, codigo } = await jogando()
    hora += 2 * PASSA + 19_999
    const { momento } = await s.olhar(codigo)
    expect(momento).toMatchObject({ fase: 'pergunta', i: 2 })
    hora += 1 + FOLGA
    const v = await s.olhar(codigo)
    expect(v.momento).toMatchObject({ fase: 'resposta', i: 2 })
    expect(v.momento.cedo).toBeUndefined()
  })
  it('ao jogar de novo, não espera quem não respondeu nada na partida anterior, até a pessoa responder de novo', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    const c = { codigo, ...(await s.pedir('entrar', { codigo, nome: 'Cida' })).eu }
    const responde = async (e: Eu, i: number, partida: number) => s.pedir('responder', { ...e, codigo, partida, i, alternativa: 0 })
    for (let i = 0; i < 5; i++) {
      await responde(a, i, partida)
      if (i) await responde(c, i, partida)
      await passar(s, codigo)
    }
    expect((await s.olhar(codigo)).momento.fase).toBe('fim')
    await s.pedir('comecar', a)
    hora += CONTAGEM + 4000
    // Beto não respondeu nada na primeira. Ana e Cida seguem no ritmo delas desde a primeira pergunta.
    await responde(a, 0, 2)
    expect((await s.olhar(codigo)).momento.fase).toBe('pergunta')
    await responde(c, 0, 2)
    expect((await s.olhar(codigo)).momento).toMatchObject({ fase: 'resposta', i: 0, de: hora })
    // Beto pegou o celular de novo.
    hora += PAUSA + 1000
    for (const e of [b, a, c]) await responde(e, 1, 2)
    hora += PAUSA + 1000
    for (const e of [a, c]) await responde(e, 2, 2)
    hora += 18_000
    expect((await s.olhar(codigo)).momento).toMatchObject({ fase: 'pergunta', i: 2 })
  })
  it('quem não respondeu nada na anterior e avisa que voltou é esperado como todos', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    for (let i = 0; i < 5; i++) {
      await s.pedir('responder', { ...a, partida, i, alternativa: 0 })
      await passar(s, codigo)
    }
    const { sala } = await s.pedir('comecar', a)
    expect(sala.longe).toEqual([b.id])
    // O aparelho manda só quem ela é. O nome e o tecido ficam como estavam.
    const v = await s.pedir('entrar', b)
    expect(v.sala.longe).toBeUndefined()
    expect(v.sala.placar.map((x) => [x.nome, x.pano])).toEqual(sala.placar.map((x) => [x.nome, x.pano]))
    hora += CONTAGEM + 1000
    await s.pedir('responder', { ...a, partida: 2, i: 0, alternativa: 0 })
    hora += 18_000
    expect((await s.olhar(codigo)).momento.fase).toBe('pergunta')
  })
  it('quem chama a próxima partida e quem chegou no fim da anterior são esperados como todos', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    for (let i = 0; i < 4; i++) {
      await s.pedir('responder', { ...a, partida, i, alternativa: 0 })
      await passar(s, codigo)
    }
    // Cida chega na última pergunta: não deu tempo de responder nada.
    const c = { codigo, ...(await s.pedir('entrar', { codigo, nome: 'Cida' })).eu }
    await passar(s, codigo)
    await s.pedir('comecar', b)
    hora += CONTAGEM + 1000
    await s.pedir('responder', { ...a, partida: 2, i: 0, alternativa: 0 })
    hora += 18_000
    await s.pedir('responder', { ...b, partida: 2, i: 0, alternativa: 0 })
    expect((await s.olhar(codigo)).momento.fase).toBe('pergunta')
    await s.pedir('responder', { ...c, partida: 2, i: 0, alternativa: 0 })
    expect((await s.olhar(codigo)).momento.fase).toBe('resposta')
  })
  it('sair e voltar não muda o que já passou nem perde os pontos', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    await s.pedir('responder', { ...a, partida, i: 0, alternativa: 0 })
    hora += 5000
    await s.pedir('responder', { ...b, partida, i: 0, alternativa: 0 })
    const antes = await s.olhar(codigo)
    hora += 1000
    await s.pedir('sair', b)
    await s.pedir('entrar', { ...b, nome: 'Beto' })
    const depois = await s.olhar(codigo)
    expect(depois.momento).toEqual(antes.momento)
    expect(depois.placar).toEqual(antes.placar)
  })
  it('quem sai e volta na última pergunta continua no placar do fim, com os pontos que tinha', async () => {
    const { s, codigo, b, partida } = await jogando()
    for (let i = 0; i < 4; i++) {
      const { rodada } = await s.olhar(codigo)
      await s.pedir('responder', { ...b, partida, i, alternativa: certaDe(rodada!) })
      await passar(s, codigo)
    }
    const c = { codigo, ...(await s.pedir('entrar', { codigo, nome: 'Cida' })).eu }
    expect((await s.olhar(codigo)).momento).toMatchObject({ fase: 'pergunta', i: 4 })
    await s.pedir('sair', b)
    await s.pedir('entrar', { ...b, nome: 'Beto' })
    // Nesta ele já não responde.
    expect((await s.olhar(codigo)).jogam).not.toContain(b.id)
    await passar(s, codigo)
    const v = await s.olhar(codigo)
    expect(v.momento.fase).toBe('fim')
    expect(v.placar[0]).toMatchObject({ id: b.id, certas: 4 })
    expect(v.jogam).toContain(b.id)
    // Quem só chegou no fim não jogou.
    expect(v.jogam).not.toContain(c.id)
  })
  it('quem criou sai, e outra pessoa passa a cuidar da sala', async () => {
    const { s, codigo, a, b } = await comDois()
    expect((await s.olhar(codigo)).criou).toBe(a.id)
    await s.pedir('sair', a)
    const v = await s.olhar(codigo)
    expect([v.dono, v.criou]).toEqual([b.id, a.id])
  })
  it('todos saem e alguns voltam: quem está na sala cuida dela', async () => {
    const { s, codigo, a, b } = await comDois()
    const c = { codigo, ...(await s.pedir('entrar', { codigo, nome: 'Cida' })).eu }
    for (const e of [a, b, c]) await s.pedir('sair', e)
    expect((await s.pedir('entrar', { ...a, nome: 'Ana' })).sala.dono).toBe(a.id)
    const v = (await s.pedir('entrar', { ...b, nome: 'Beto' })).sala
    expect(v.dono).toBe(a.id)
    expect(v.placar.filter((x) => !x.saiu).map((x) => x.nome)).toEqual(['Ana', 'Beto'])
    // Quem volta com a sala cuidada não toma o lugar de quem está cuidando.
    await s.pedir('sair', a)
    expect((await s.pedir('entrar', { ...a, nome: 'Ana' })).sala.dono).toBe(b.id)
  })
  it('voltar com outro nome troca o nome, sem repetir o de ninguém', async () => {
    const { s, codigo, a, b } = await comDois()
    const nomes = async () => (await s.olhar(codigo)).placar.map((x) => x.nome)
    await s.pedir('sair', b)
    await s.pedir('entrar', { ...b, nome: 'Bento' })
    expect(await nomes()).toEqual(['Ana', 'Bento'])
    await s.pedir('sair', b)
    await s.pedir('entrar', { ...b, nome: 'ana' })
    expect(await nomes()).toEqual(['Ana', 'ana 2'])
    // Mandado de novo, porque a resposta se perdeu, não vira 'ana 3'.
    const { v } = await s.olhar(codigo)
    await s.pedir('entrar', { ...b, nome: 'ana' })
    expect(await nomes()).toEqual(['Ana', 'ana 2'])
    expect((await s.olhar(codigo)).v).toBe(v)
    // Sem nome, ou só com o que não se vê, fica o de antes.
    await s.pedir('sair', a)
    expect((await s.pedir('entrar', { ...a, nome: ' \u200b' })).recusa).toBeUndefined()
    expect(await nomes()).toEqual(['Ana', 'ana 2'])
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
    hora += 5 * PASSA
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
    for (const passou of [0, CONTAGEM, 5 * PASSA]) {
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
  it('uma resposta que saiu a tempo e chegou um pouco depois ainda vale, e a certa só aparece depois disso', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    const certa = certaDe((await s.olhar(codigo)).rodada!)
    hora += 20_700
    const v = await s.olhar(codigo)
    // O relógio já marca zero, e o servidor ainda não conta nada.
    expect(v.momento).toMatchObject({ fase: 'pergunta', i: 0, ate: hora - 700 })
    expect(v.revelada).toBeUndefined()
    expect(JSON.stringify(await s.pedir('responder', { ...a, partida, i: 0, alternativa: certa }))).not.toContain('"certa"')
    hora += FOLGA - 700
    const depois = await s.olhar(codigo)
    expect(depois.momento).toMatchObject({ fase: 'resposta', i: 0, de: hora, ate: hora + PAUSA })
    expect(depois.revelada!.respostas).toEqual({ [a.id]: certa })
    // No último instante, vale só o acerto.
    expect(depois.placar.find((x) => x.id === a.id)!.pontos).toBe(10)
    // Com a certa na tela, ninguém mais responde.
    expect((await s.pedir('responder', { ...b, partida, i: 0, alternativa: certa })).recusa).toBe('fora-da-hora')
  })
  it('se a última resposta que faltava chega na folga, a certa aparece na hora', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    hora += 5000
    await s.pedir('responder', { ...b, partida, i: 0, alternativa: 0 })
    hora += 15_400
    await s.pedir('responder', { ...a, partida, i: 0, alternativa: 0 })
    const v = await s.olhar(codigo)
    expect(v.momento.fase).toBe('resposta')
    expect(v.momento.cedo).toBeUndefined()
    expect(v.revelada!.respostas).toEqual({ [a.id]: 0, [b.id]: 0 })
  })
  it('enquanto o tempo corre, nada na pergunta conta a resposta: nem o nome dela no banco', async () => {
    const { s, codigo, a, b, partida } = await jogando({ quantas: 5, segundos: 20, tipo: 'lacuna' })
    const v = await s.olhar(codigo)
    expect(v.rodada).not.toHaveProperty('id')
    for (const e of [a, b]) await s.pedir('responder', { ...e, partida, i: 0, alternativa: 0 })
    expect((await s.olhar(codigo)).rodada!.id).toMatch(/^lacuna-/)
  })
  it('jogar de novo zera o placar e traz perguntas que a sala não viu', async () => {
    const { s, codigo, b } = await jogando()
    hora += 5 * PASSA + 1
    const antes = (await s.olhar(codigo)).revisao!.map((x) => x.pergunta + x.resposta + x.ref)
    await s.pedir('comecar', b)
    hora += CONTAGEM + 5 * PASSA + 1
    const v = await s.olhar(codigo)
    expect(v.partida).toBe(2)
    for (const x of v.revisao!) expect(antes).not.toContain(x.pergunta + x.resposta + x.ref)
  })
  it('jogar de novo guarda o resumo da partida anterior, para quem não viu o fim', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    const c = { codigo, ...(await s.pedir('entrar', { codigo, nome: 'Cida' })).eu }
    for (let i = 0; i < 5; i++) {
      const certa = certaDe((await s.olhar(codigo)).rodada!)
      if (i < 3) await s.pedir('responder', { ...a, partida, i, alternativa: certa })
      await s.pedir('responder', { ...b, partida, i, alternativa: (certa + 1) % 2 })
      // Quem saiu no meio também tem os pontos do que jogou.
      if (i === 2) await s.pedir('sair', a)
      await passar(s, codigo)
    }
    const fim = await s.olhar(codigo)
    expect(fim.momento.fase).toBe('fim')
    expect(fim.anteriores).toBeUndefined()
    await s.pedir('comecar', c)
    const { anteriores } = await s.olhar(codigo)
    // A mesma hora que o aparelho usaria se tivesse visto o fim: é ela que impede de contar duas vezes.
    const primeira = { partida, comecou: fim.comecou, total: 5 }
    expect(anteriores).toEqual([{ ...primeira, certas: { [a.id]: 3, [b.id]: 0 } }])
    // Quem saiu e volta depois recebe o resumo também.
    expect((await s.pedir('entrar', { ...a, nome: 'Ana' })).sala.anteriores![0].certas[a.id]).toBe(3)

    // Outra partida, só com Beto e Cida. De Beto fica a última; a de Ana, que ainda não voltou a jogar, continua guardada.
    await s.pedir('sair', a)
    hora += CONTAGEM + 1000
    for (const e of [b, c]) await s.pedir('responder', { ...e, partida: 2, i: 0, alternativa: 0 })
    while ((await s.olhar(codigo)).momento.fase !== 'fim') hora += 1000
    const { comecou } = await s.olhar(codigo)
    await s.pedir('comecar', c)
    expect((await s.olhar(codigo)).anteriores).toEqual([
      { ...primeira, certas: { [a.id]: 3 } },
      { partida: 2, comecou, total: 5, certas: { [b.id]: expect.any(Number) as number, [c.id]: expect.any(Number) as number } },
    ])
  })
  it('a sala guarda poucos resumos, por mais partidas que tenha', async () => {
    const { s, codigo, a, b } = await jogando({ quantas: 5, segundos: 15 })
    let quem = b
    for (let partida = 1; partida < 15; partida++) {
      await s.pedir('responder', { ...quem, partida, i: 0, alternativa: 0 })
      while ((await s.olhar(codigo)).momento.fase !== 'fim') hora += 1000
      await s.pedir('sair', quem)
      quem = { codigo, ...(await s.pedir('entrar', { codigo, nome: 'Mais um' })).eu }
      await s.pedir('comecar', a)
      hora += CONTAGEM + 1000
    }
    const { anteriores } = await s.olhar(codigo)
    expect(anteriores!.length).toBeLessThanOrEqual(8)
    expect(anteriores!.at(-1)!.partida).toBe(14)
  })
  it('uma partida recebe até 16 pessoas, contando quem jogou e saiu, e quem já é da sala sempre volta', async () => {
    const { s, codigo, a, b, partida } = await jogando()
    // A cada pergunta, até seis entram, e quem já pode jogar responde e sai.
    const turma: (Eu & { codigo: string })[] = []
    const saidos = new Map<string, Eu>()
    for (let i = 0; i < 5; i++) {
      for (let r; turma.length < 6 && !(r = await s.pedir('entrar', { codigo, nome: 'Mais um' })).recusa; ) turma.push({ codigo, ...r.eu })
      const { jogam } = await s.olhar(codigo)
      for (const e of [a, b, ...turma].filter((e) => jogam.includes(e.id))) await s.pedir('responder', { ...e, partida, i, alternativa: 0 })
      const saem = turma.filter((e) => jogam.includes(e.id))
      for (const e of saem) {
        await s.pedir('sair', turma.splice(turma.indexOf(e), 1)[0])
        saidos.set(e.id, e)
      }
      if (i < 4) await passar(s, codigo)
    }
    const { placar } = await s.olhar(codigo)
    expect(placar).toHaveLength(MAX_NA_PARTIDA)
    expect(placar.filter((x) => !x.saiu).length).toBeLessThan(8)
    const primeiro = placar.find((x) => x.saiu)!
    expect((await s.pedir('entrar', { codigo, nome: 'Mais um' })).recusa).toBe('cheia')
    expect((await s.pedir('entrar', { ...saidos.get(primeiro.id)!, nome: 'Voltei' })).sala.placar.find((x) => x.id === primeiro.id)).toMatchObject({ nome: 'Voltei', saiu: false })
    // Uma partida nova começa só com quem está na sala.
    await passar(s, codigo)
    await passar(s, codigo)
    await s.pedir('comecar', a)
    expect((await s.pedir('entrar', { codigo, nome: 'Mais um' })).recusa).toBeUndefined()
  })
})

describe('o limite de cada endereço da internet', () => {
  const codigoDe = (k: number) => Array.from({ length: 5 }, (_, i) => 'BCDFGHJKLMNPQRSTVWXZ'[Math.floor(k / 20 ** i) % 20]).join('')
  /** Conta as leituras, que são o que custa. */
  function contando() {
    const cofre = naMemoria()
    const n = { leituras: 0 }
    return { n, s: servidor({ ...cofre, ler: (c) => (n.leituras++, cofre.ler(c)) }) }
  }
  it('uma igreja inteira no mesmo wi-fi joga: 300 pessoas por um minuto', async () => {
    hora += 10_000_000
    const { s } = contando()
    const salas: { codigo: string; eus: (Eu & { codigo: string })[] }[] = []
    // As salas nascem aos poucos: dez por minuto.
    for (let k = 0; k < 38; k++) {
      if (k % 10 === 0) hora += 60_001
      const x = await s.pedir('criar', { nome: 'Ana', config: { quantas: 5, segundos: 15 } }, 'igreja')
      const { codigo } = x.sala
      const eus = [{ codigo, ...x.eu }]
      for (let i = 1; i < 8; i++) eus.push({ codigo, ...(await s.pedir('entrar', { codigo, nome: `P${i}` }, 'igreja')).eu })
      salas.push({ codigo, eus })
    }
    hora += 60_001
    for (const { eus } of salas) await s.pedir('comecar', eus[0], 'igreja')
    // Cada aparelho pergunta umas 80 vezes por minuto e responde umas 5.
    const recusas = new Set<string | undefined>()
    for (let k = 0; k < 80; k++) {
      hora += 740
      for (const { codigo, eus } of salas) for (const e of eus) {
        recusas.add((await s.buscar(codigo, 'igreja')).recusa)
        if (k % 16 === 8) recusas.add((await s.pedir('responder', { ...e, partida: 1, i: 99, alternativa: 0 }, 'igreja')).recusa)
      }
    }
    expect([...recusas].sort()).toEqual(['fora-da-hora', undefined])
  }, 30_000)
  it('quem testa código atrás de código para logo, e quem está jogando no mesmo endereço não percebe', async () => {
    hora += 10_000_000
    const { s, n } = contando()
    const a = await s.pedir('criar', { nome: 'Ana' }, 'casa')
    const antes = n.leituras
    const recusas: (string | undefined)[] = []
    for (let k = 0; k < 1000; k++) recusas.push((await s.buscar(codigoDe(k * 7 + 1), 'casa')).recusa)
    const erradas = recusas.filter((r) => r === 'nao-existe').length
    expect(erradas).toBeGreaterThanOrEqual(30)
    expect(erradas).toBeLessThanOrEqual(100)
    expect(recusas.at(-1)).toBe('devagar')
    expect(n.leituras - antes).toBe(erradas)
    expect((await s.buscar(a.sala.codigo, 'casa')).recusa).toBeUndefined()
    expect((await s.pedir('entrar', { codigo: a.sala.codigo, nome: 'Beto' }, 'casa')).recusa).toBeUndefined()
    expect((await s.pedir('entrar', { codigo: codigoDe(9000), nome: 'Beto' }, 'casa')).recusa).toBe('devagar')
    // Outro endereço não paga por ele, e um minuto depois ele também pode.
    expect((await s.buscar(codigoDe(9001), 'outra')).recusa).toBe('nao-existe')
    hora += 60_001
    expect((await s.buscar(codigoDe(9001), 'casa')).recusa).toBe('nao-existe')
    // Tudo de uma vez também não passa: conta antes de procurar.
    const juntas = await Promise.all(Array.from({ length: 500 }, (_, k) => s.buscar(codigoDe(20_000 + k), 'casa')))
    expect(juntas.filter((r) => r.recusa === 'nao-existe').length).toBeLessThanOrEqual(100)
  })
  it('um servidor que acabou de ligar recebe todo mundo ao mesmo tempo, sem recusar nem contar como código errado', async () => {
    hora += 10_000_000
    const cofre = naMemoria()
    const quente = servidor(cofre)
    const criar = async () => (await quente.pedir('criar', { nome: 'Ana' })).sala.codigo
    const codigos = await Promise.all(Array.from({ length: 38 }, criar))
    let leituras = 0
    const frio = servidor({ ...cofre, ler: async (c) => (leituras++, await new Promise((ok) => setTimeout(ok, 20)), cofre.ler(c)) })
    const recusas = await Promise.all(Array.from({ length: 300 }, async (_, k) => (await frio.buscar(codigos[k % 38], 'igreja')).recusa))
    expect(recusas.filter(Boolean)).toEqual([])
    // Oito pessoas da mesma sala custam uma leitura.
    expect(leituras).toBe(38)
    // Ninguém errou nada: ainda cabem os 60 erros do minuto. Depois deles, nem uma sala que este servidor não conhece.
    const nova = await criar()
    for (let k = 0; k < 60; k++) expect((await frio.buscar(codigoDe(k * 7 + 1), 'igreja')).recusa).toBe('nao-existe')
    for (let k = 0; k < 100; k++) expect((await frio.buscar(nova, 'igreja')).recusa).toBe('devagar')
    expect((await frio.buscar(codigos[3], 'igreja')).recusa).toBeUndefined()
  })
  it('cria no máximo dez salas por minuto', async () => {
    hora += 10_000_000
    const s = servidor()
    const criar = async () => (await s.pedir('criar', { nome: 'Ana' }, 'casa')).recusa
    for (let k = 0; k < 10; k++) expect(await criar()).toBeUndefined()
    expect(await criar()).toBe('devagar')
    hora += 60_001
    expect(await criar()).toBeUndefined()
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

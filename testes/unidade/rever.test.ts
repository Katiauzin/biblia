import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { acabou, confere, guardar, mexer, nova, pular, responder, seguir, soDeCor, tirar } from '@/componentes/rever/partida'
import { trechoDoItem, versoDoItem } from '@/componentes/rever/versos'
import { opcoesDo } from '@/componentes/trilha/aula'
import { banco } from '@/dados/banco'
import { guardarFio } from '@/dados/fio'
import { existe, exercicioDe } from '@/dados/itensDeRever'
import { contarRevisao, errou, guardarPassoDeCor, lerDeHoje, porDeVolta, quantosDeCor, revisto, tirarDaLista } from '@/dados/rever'
import { UNIDADES } from '@/dados/trilha'
import { comSemente } from '@/nucleo/acaso'
import { diaCorrido } from '@/nucleo/calendario'
import { deHoje, depois, errado, errosDoQuiz, INTERVALOS, ITEM, qualFica, type Revisao } from '@/nucleo/rever'
import type { Livro } from '@/nucleo/tipos'
import { lerTrecho } from '@/nucleo/trecho'
import { BASE, EXTRAS, type IdVersao } from '@/nucleo/versoes'
import afirmacoes from '../../conteudo/jogos/afirmacoes.json'
import falas from '../../conteudo/jogos/falas.json'
import lacunas from '../../conteudo/jogos/lacunas.json'
import perguntas from '../../conteudo/perguntas.json'
import { lerLivro } from '../tela/texto'

const HOJE = diaCorrido(new Date())
/** Uma versão que não é a principal. */
const OUTRA = EXTRAS[0].id
const r = (item: string, x: Partial<Revisao> = {}): Revisao => ({ item, passo: 0, vence: HOJE, em: 1, ...x })
beforeEach(() => Promise.all(banco.tables.map((t) => t.clear())))
afterEach(() => vi.restoreAllMocks())
/** O aparelho sem espaço. Chame a função devolvida para ele voltar a guardar. */
function semEspaco() {
  const cheio = () => {
    throw new DOMException('cheio', 'QuotaExceededError')
  }
  const espias = (['put', 'add'] as const).map((f) => vi.spyOn(IDBObjectStore.prototype, f).mockImplementation(cheio))
  return () => espias.forEach((e) => e.mockRestore())
}

describe('o que volta outro dia', () => {
  it('acertando sempre, volta em 1, 3, 7, 15 e 30 dias e depois sai em silêncio', () => {
    let x = errado('quiz/reis-001', 100, 1)
    const voltas: number[] = [x.vence - 100]
    let hoje = x.vence
    while (!(x = depois(x, true, hoje, 1)).fora) {
      voltas.push(x.vence - hoje)
      hoje = x.vence
    }
    expect(voltas).toEqual([...INTERVALOS])
  })
  it('errou: volta amanhã e recomeça', () => {
    expect(depois(r('a', { passo: 3 }), false, 100, 5)).toMatchObject({ passo: 0, vence: 101, em: 5 })
  })
  it('no máximo cinco por dia, os que esperam há mais tempo primeiro, sem os que saíram', () => {
    const lista = [r('a', { vence: HOJE + 1 }), r('b', { fora: true }), ...[5, 2, 4, 1, 3, 6].map((n) => r(`x${n}`, { vence: HOJE - n }))]
    expect(deHoje(lista, HOJE).map((x) => x.item)).toEqual(['x6', 'x5', 'x4', 'x3', 'x2'])
  })
  it('o que a pessoa já reviu hoje conta nos cinco', () => {
    const lista = [...[1, 2, 3, 4, 5, 6].map((n) => r(`x${n}`, { vence: HOJE - 1 })), ...['a', 'b', 'c'].map((n) => r(n, { vence: HOJE + 3, visto: HOJE })), r('d', { vence: HOJE + 2, visto: HOJE - 1 })]
    expect(deHoje(lista, HOJE)).toHaveLength(2)
    expect(deHoje([...lista, ...['e', 'f', 'g'].map((n) => r(n, { fora: true, visto: HOJE }))], HOJE)).toEqual([])
  })
  it('a lista de quem já jogava começa com as perguntas erradas por último', () => {
    const q = (id: string, em: number, certa: boolean) => ({ id, em, certa })
    expect(errosDoQuiz([q('a-001', 1, false), q('a-001', 2, true), q('b-001', 1, true), q('b-001', 3, false), q('c-001', 2, false)], HOJE).map((x) => x.item)).toEqual(['quiz/b-001', 'quiz/c-001'])
  })
  it('ao juntar aparelhos, vale o mais recente, e o passo de cor não volta atrás', () => {
    const d = (feito: number, em: number) => r('decor/JHN.3.16', { em, decor: { feito, versao: BASE } })
    expect(qualFica(d(4, 1), d(2, 9))).toMatchObject({ em: 9, decor: { feito: 4 } })
    expect(qualFica(r('a', { em: 1 }), r('a', { em: 9, fora: true })).fora).toBe(true)
  })
})

describe('no aparelho', () => {
  it('o erro de agora só volta amanhã; revisto, diz quando volta', async () => {
    await errou('vf/criacao-01')
    expect(await lerDeHoje(() => true)).toEqual([])
    await banco.rever.update('vf/criacao-01', { vence: HOJE })
    expect((await lerDeHoje(() => true)).map((x) => x.item)).toEqual(['vf/criacao-01'])
    expect(await lerDeHoje(() => false)).toEqual([])
    expect(await revisto('vf/criacao-01', true)).toBe(true)
    expect(await banco.rever.get('vf/criacao-01')).toMatchObject({ passo: 1, vence: HOJE + 3 })
  })
  it('quem tira da lista não vê mais, até errar de novo', async () => {
    await banco.rever.put(r('quiz/reis-001'))
    await tirarDaLista('quiz/reis-001')
    expect(await lerDeHoje(() => true)).toEqual([])
    await errou('quiz/reis-001')
    expect((await banco.rever.get('quiz/reis-001'))!.fora).toBeUndefined()
  })
  it('de cor: só depois do quarto passo entra na lista, e refazer um passo não o tira', async () => {
    await guardarPassoDeCor('JHN.3.16', 2, BASE)
    expect(await banco.rever.get('decor/JHN.3.16')).toMatchObject({ fora: true, decor: { feito: 2 } })
    await guardarPassoDeCor('JHN.3.16', 4, BASE)
    expect(await banco.rever.get('decor/JHN.3.16')).toMatchObject({ vence: HOJE + 1, decor: { feito: 4 } })
    expect((await banco.rever.get('decor/JHN.3.16'))!.fora).toBeUndefined()
    await banco.rever.update('decor/JHN.3.16', { passo: 2, vence: HOJE + 7 })
    await guardarPassoDeCor('JHN.3.16', 1, BASE)
    expect(await banco.rever.get('decor/JHN.3.16')).toMatchObject({ passo: 2, vence: HOJE + 7, decor: { feito: 4 } })
    // Em outra versão, as palavras são outras: começa de novo.
    await guardarPassoDeCor('JHN.3.16', 1, OUTRA)
    expect(await banco.rever.get('decor/JHN.3.16')).toMatchObject({ fora: true, decor: { feito: 1, versao: OUTRA } })
  })
  it('de cor: cada parte de um versículo comprido tem o seu registro, e as duas contam um versículo só', async () => {
    await guardarPassoDeCor('JHN.15.16', 4, BASE, { de: 0, ate: 9 })
    await guardarPassoDeCor('JHN.15.16', 1, BASE, { de: 10, ate: 35 })
    expect(await banco.rever.get('decor/JHN.15.16/0-9')).toMatchObject({ vence: HOJE + 1, decor: { feito: 4, de: 0, ate: 9 } })
    expect(await banco.rever.get('decor/JHN.15.16/10-35')).toMatchObject({ fora: true, decor: { feito: 1 } })
    expect(quantosDeCor(await banco.rever.toArray())).toBe(1)
  })
  it('o Fio do dia conta o dia e a missão de ler uma vez, só no fim', async () => {
    const f = { dia: HOJE, ref: 'JHN.3.16', versao: BASE as IdVersao }
    await guardarFio({ ...f, passo: 'pensar' })
    expect(await banco.dias.count()).toBe(0)
    await guardarFio({ ...f, passo: 'pronto', de: 1, ate: 3 })
    await guardarFio({ ...f, passo: 'ler', de: 1, ate: 3 })
    expect(await banco.fios.get(HOJE)).toMatchObject({ passo: 'pronto', de: 1, ate: 3 })
    expect((await banco.dias.toArray()).map((d) => [d.dia, d.soMarcas])).toEqual([[HOJE, undefined]])
    expect((await banco.partidas.toArray()).map((p) => [p.jogo, p.modo, p.dia])).toEqual([['missao', 'ler', HOJE]])
  })
  it('começado antes da meia-noite e terminado depois, conta no dia em que começou', async () => {
    await guardarFio({ dia: HOJE - 1, ref: 'JHN.3.16', passo: 'pronto' })
    expect((await banco.dias.toArray()).map((d) => d.dia)).toEqual([HOJE - 1])
    expect((await banco.partidas.toArray()).map((p) => p.dia)).toEqual([HOJE - 1])
  })
  it('a mesma resposta guardada de novo não anda dois passos, e a de depois não some', async () => {
    const quando = new Date()
    await banco.rever.put(r('quiz/reis-001', { passo: 1 }))
    await revisto('quiz/reis-001', true, quando)
    await revisto('quiz/reis-001', true, quando)
    expect(await banco.rever.get('quiz/reis-001')).toMatchObject({ passo: 2, vence: HOJE + 7, visto: HOJE })
    // Errou no jogo depois de rever: recarregar a tela de rever não apaga o erro.
    await errou('quiz/reis-001')
    await revisto('quiz/reis-001', true, quando)
    expect(await banco.rever.get('quiz/reis-001')).toMatchObject({ passo: 0, vence: HOJE + 1, visto: HOJE })
  })
  it('tirar da lista se desfaz', async () => {
    await banco.rever.put(r('quiz/reis-001', { passo: 2, vence: HOJE + 7 }))
    await tirarDaLista('quiz/reis-001')
    await porDeVolta('quiz/reis-001')
    const x = (await banco.rever.get('quiz/reis-001'))!
    expect(x).toMatchObject({ passo: 2, vence: HOJE + 7 })
    expect('fora' in x).toBe(false)
  })
  it('no fim, conta o dia e a missão de jogar uma vez só', async () => {
    const quando = new Date()
    await contarRevisao(quando)
    await contarRevisao(quando)
    expect((await banco.dias.toArray()).map((d) => d.dia)).toEqual([HOJE])
    expect((await banco.partidas.toArray()).map((p) => [p.jogo, p.modo, p.dia])).toEqual([['missao', 'jogar', HOJE]])
  })
})

/** Todos os itens que podem entrar na lista pelos jogos e pelas lições. */
const TODOS = [
  ...perguntas.map((x) => `quiz/${x.id}`),
  ...afirmacoes.map((x) => `vf/${x.id}`),
  ...lacunas.map((x) => `lacuna/${x.id}`),
  ...falas.map((x) => `disse/${x.id}`),
  ...UNIDADES.flatMap((u) => u.licoes.flatMap((l) => l.passos.map((_, n) => `licao/${l.id}/${n}`))),
]
/** Um item de cada jogo, o primeiro do arquivo: assim o teste não depende de um id que pode sair do conteúdo. */
const DE_TUDO = [`quiz/${perguntas[0].id}`, `vf/${afirmacoes[0].id}`, `lacuna/${lacunas[0].id}`, `disse/${falas[0].id}`]

describe('o conteúdo de cada item', () => {
  it('todo item dos jogos e das lições tem exercício, e o que saiu do app não', () => {
    expect(new Set(TODOS).size).toBe(TODOS.length)
    for (const item of TODOS) {
      expect(ITEM.test(item), item).toBe(true)
      expect(existe(item), item).toBe(true)
    }
    for (const item of ['quiz/nenhuma-999', 'vf/x', 'licao/comeco-1-luz/99', 'licao/nenhuma/0', 'licao/comeco-1-luz', 'decor/JHN.3.99', 'decor/XXX.1.1', 'outro/1']) expect(existe(item), item).toBe(false)
    expect(existe('decor/JHN.3.16')).toBe(true)
    expect(existe('decor/JHN.15.16/10-35')).toBe(true)
  })
  it('o versículo mostrado é o que decide a resposta, e cabe na tela', () => {
    const livros = new Map<string, Livro>()
    const cap = (l: string, c: number) => {
      if (!livros.has(l)) livros.set(l, lerLivro(l))
      return livros.get(l)!.capitulos[c - 1]
    }
    for (const item of TODOS) {
      const t = lerTrecho(trechoDoItem(item))!
      const v = versoDoItem(cap(t.l, t.c), { item })
      const e = exercicioDe(item)!
      const achado = lerTrecho(v.ref)!
      if ('ref' in e) expect(achado.vs.every((x) => t.vs.includes(x)), item).toBe(true)
      expect(v.texto.length, item).toBeGreaterThan(8)
      if (!('evidencia' in e)) continue
      expect(achado.vs.length, item).toBeLessThanOrEqual(3)
      expect(v.texto.length, item).toBeLessThan(480)
      // O texto perde as aspas sem par; o resto é a evidência, letra por letra.
      const semAspas = (x: string) => x.replace(/[“”‘’]/g, '')
      expect(semAspas(v.texto), item).toContain(semAspas(e.evidencia).slice(1, -1))
    }
  })
})

describe('a partida de rever', () => {
  const agora = new Date()
  const feita = (n: number) => {
    let p = nova(DE_TUDO.map((item, i) => r(item, { passo: i })), agora, comSemente(7))
    for (let i = 0; i < n; i++) p = seguir(responder(p, i % 2 === 0, { escolhida: opcoesDo(exercicioDe(DE_TUDO[i])!, p.pontos[i])[0] }, agora))
    return p
  }
  it('diz daqui a quantos dias cada um volta', () => {
    const p = feita(4)
    expect(p.pontos.map((x) => x.volta)).toEqual([3, 1, 15, 1])
    expect([p.atual, acabou(p)]).toEqual([4, true])
    const ultimo = responder(nova([r(DE_TUDO[0], { passo: 4 })], agora), true, {}, agora)
    expect(ultimo.pontos[0].volta).toBe(0)
  })
  it('não segue sem resposta, e a segunda resposta não vale', () => {
    const p = feita(1)
    expect(seguir(p)).toBe(p)
    const q = responder(p, true, {}, agora)
    expect(responder(q, false, {}, agora).pontos[1].vez.certa).toBe(true)
    expect(mexer(q, { errou: true }).pontos[1].vez.errou).toBeUndefined()
    expect(tirar(q, true).pontos.map((x) => x.fora)).toEqual([undefined, true, undefined, undefined])
  })
  it('o versículo guardado de cor passa pelas letras e pelo pano, e o que não abriu fica para depois', () => {
    const p = nova([r('decor/JHN.3.16', { decor: { feito: 4, versao: BASE } }), r(DE_TUDO[0])], agora)
    const q = soDeCor(p)
    expect(q.pontos.map((x) => x.semLetras)).toEqual([true, undefined])
    expect(confere(JSON.parse(JSON.stringify(q)), agora)).toBe(true)
    const so = pular(p)
    expect([so.atual, so.pontos.map((x) => x.r.item)]).toEqual([0, [DE_TUDO[0]]])
    expect(so.pontos[0].vez.certa).toBeUndefined()
  })
  it('diz quando o aparelho não deixou guardar, e guarda tudo quando ele volta a deixar', async () => {
    const itens = DE_TUDO.slice(0, 2).map((item) => r(item))
    await banco.rever.bulkPut(itens)
    const um = responder(nova(itens, agora), true, {}, agora)
    const deEspaco = semEspaco()
    expect(await guardar(um)).toBe(false)
    const dois = responder(seguir(um), false, {}, agora)
    expect(await guardar(dois)).toBe(false)
    deEspaco()
    expect(await banco.rever.toArray()).toEqual(expect.arrayContaining(itens))
    expect(await banco.dias.count()).toBe(0)

    // Com a marca de que faltou guardar, a primeira resposta vai junto com a segunda.
    expect(await guardar({ ...dois, guardou: false })).toBe(true)
    expect(await banco.rever.get(DE_TUDO[0])).toMatchObject({ passo: 1, vence: HOJE + 3 })
    expect(await banco.rever.get(DE_TUDO[1])).toMatchObject({ passo: 0, vence: HOJE + 1 })
    expect((await banco.dias.toArray()).map((d) => d.dia)).toEqual([HOJE])
  })
  it('tirar da lista e pôr de volta também dizem se deu certo', async () => {
    const itens = DE_TUDO.slice(0, 2).map((item) => r(item))
    await banco.rever.bulkPut(itens)
    const p = responder(nova(itens, agora), true, {}, agora)
    expect(await guardar(tirar(p, true))).toBe(true)
    expect(await banco.rever.get(DE_TUDO[0])).toMatchObject({ passo: 1, fora: true })
    expect(await guardar(tirar(p, false))).toBe(true)
    expect('fora' in (await banco.rever.get(DE_TUDO[0]))!).toBe(false)
    const deEspaco = semEspaco()
    expect(await guardar(tirar(p, true))).toBe(false)
    deEspaco()
  })
  it('enquanto a pessoa responde, a partida vale em todo passo de todo tipo de exercício', () => {
    // A tela confere a partida a cada mudança: uma recusa no meio jogaria fora a resposta.
    const um = new Map(TODOS.map((item) => [exercicioDe(item)!.t, item]))
    expect(um.size).toBe(6)
    for (const [t, item] of um) {
      const p = nova([r(item)], agora, comSemente(7))
      const [x] = p.pontos
      const passos = t === 'pares' ? [mexer(p, { errou: true }), mexer(p, { ligados: [1] }), responder(mexer(p, { ligados: [1] }), true, { ligados: x.ordem })] : t === 'ordem' ? [mexer(p, { ordem: x.ordem.toReversed() }), responder(p, false)] : opcoesDo(exercicioDe(item)!, x).map((escolhida) => responder(p, true, { escolhida }))
      for (const y of [p, ...passos, seguir(passos.at(-1)!), { ...passos.at(-1)!, guardou: false }]) expect(confere(y, agora), t).toBe(true)
    }
  })
  it('a aba só devolve o que ainda serve', () => {
    const deVolta = (x: unknown) => JSON.parse(JSON.stringify(x)) as unknown
    for (const n of [0, 2, 4]) expect(confere(deVolta(feita(n)), agora), String(n)).toBe(true)
    const p = feita(2)
    const amanha = new Date(agora.getTime() + 86_400_000)
    expect(confere(p, amanha)).toBe(false)
    expect(confere({ ...p, atual: 3 }, agora)).toBe(false)
    expect(confere({ ...p, pontos: [] }, agora)).toBe(false)
    expect(confere({ ...p, pontos: p.pontos.map((x) => ({ ...x, ordem: [0, 0, 1, 2] })) }, agora)).toBe(false)
    expect(confere({ ...p, pontos: [{ ...p.pontos[0], r: r('quiz/nenhuma') }] }, agora)).toBe(false)
    expect(confere(null)).toBe(false)
  })
})

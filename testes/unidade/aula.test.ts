import { beforeEach, describe, expect, it, vi } from 'vitest'
import { acabou, confere, daVez, naBarra, novaAula, opcoesDe, passoDe, respostaDe, responder, saldo, seguir, semAspasSoltas, type Aula } from '@/componentes/trilha/aula'
import { banco } from '@/dados/banco'
import { soNaMemoria } from '@/dados/naAba'
import { aberta, guardarLicao, pontoDe, seguinteNaParte, TOTAL_LICOES, UNIDADES } from '@/dados/trilha'
import { comSemente } from '@/nucleo/acaso'
import type { Partida } from '@/nucleo/guardados'
import { lerOrigem, volta } from '@/nucleo/origens'
import { idDaRevisao, QUANTOS_NA_REVISAO } from '@/nucleo/trilha'
import { versiculo } from '../tela/texto'

const [U] = UNIDADES
const TODAS = UNIDADES.flatMap((u) => u.licoes)
const ponto = (id: string) => pontoDe(id)!
const feita = (modo: string, em = 1): Partida => ({ jogo: 'licao', modo, em, dia: 1, pontos: 50, certas: 7, total: 7 })
/** Faz a aula inteira. `erra` diz quantas vezes errar cada exercício antes de acertar. */
function fazer(a: Aula, erra: (n: number) => number = () => 0) {
  const vezes = new Map<number, number>()
  const ordem: number[] = []
  while (a.etapa !== 'fim') {
    const n = a.fila[0]
    ordem.push(n)
    vezes.set(n, (vezes.get(n) ?? 0) + 1)
    a = seguir(responder(a, vezes.get(n)! > erra(n), { escolhida: opcoesDe(daVez(a))[0] }), comSemente(a.passou))
    expect(ordem.length).toBeLessThan(100)
  }
  return { a, ordem }
}

describe('os exercícios de uma aula', () => {
  it('toda lição monta os exercícios dela, com todas as alternativas e a certa entre elas', () => {
    for (const [i, l] of TODAS.entries()) {
      const a = novaAula(ponto(l.id), false, comSemente(i))
      expect(a.itens.map(passoDe)).toEqual(l.passos)
      expect(confere(JSON.parse(JSON.stringify(a)))).toBe(true)
      for (const item of a.itens) {
        const p = passoDe(item)
        if (p.t === 'ordem') expect(item.ordem, l.id).not.toEqual(p.eventos.map((_, n) => n))
        else if (p.t === 'pares') expect(item.ordem.some((n, k) => n !== item.esquerda![k])).toBe(true)
        else expect(opcoesDe(item).filter((o) => o === respostaDe(p))).toHaveLength(1)
      }
    }
  })
  it('a certa muda de lugar de uma vez para outra, menos em verdadeiro ou falso', () => {
    const lugares = new Set<number>()
    const [l] = TODAS.filter((l) => l.passos.some((p) => p.t === 'escolha'))
    for (let s = 0; s < 40; s++) {
      const a = novaAula(ponto(l.id), false, comSemente(s))
      const item = a.itens.find((i) => passoDe(i).t === 'escolha')!
      lugares.add(opcoesDe(item).indexOf(respostaDe(passoDe(item))))
      for (const i of a.itens) if (passoDe(i).t === 'vf') expect(opcoesDe(i)).toEqual(['Verdadeiro', 'Falso'])
    }
    expect(lugares.size).toBeGreaterThan(2)
  })
  it('a revisão traz exercícios de várias lições da parte', () => {
    const a = novaAula(ponto(idDaRevisao(U.id)), false, comSemente(3))
    expect(a.itens).toHaveLength(QUANTOS_NA_REVISAO)
    expect(new Set(a.itens.map((i) => i.l)).size).toBe(U.licoes.length)
    expect(confere(JSON.parse(JSON.stringify(a)))).toBe(true)
  })
})

describe('uma aula do começo ao fim', () => {
  const l = U.licoes[0]
  const n = l.passos.length
  it('tudo certo de primeira', () => {
    const { a, ordem } = fazer(novaAula(ponto(l.id), false))
    expect(ordem).toEqual(l.passos.map((_, i) => i))
    expect(saldo(a)).toEqual({ modo: l.id, pontos: 40 + 2 * n, certas: n, total: n })
  })
  it('o que não deu certo volta no fim até acertar, e só o de primeira conta', () => {
    const { a, ordem } = fazer(novaAula(ponto(l.id), false), (i) => (i === 0 ? 2 : i === 2 ? 1 : 0))
    expect(ordem).toEqual([...l.passos.map((_, i) => i), 0, 2, 0])
    expect(saldo(a)).toEqual({ modo: l.id, pontos: 40 + 2 * (n - 2), certas: n - 2, total: n })
    expect(acabou(a)).toBe(true)
  })
  it('refeita vale 10', () => expect(saldo(fazer(novaAula(ponto(l.id), true)).a).pontos).toBe(10))
  it('a segunda resposta no mesmo exercício não muda nada, e seguir sem responder também não', () => {
    const a = novaAula(ponto(l.id), false)
    expect(seguir(a)).toBe(a)
    const b = responder(a, false)
    expect(responder(b, true)).toBe(b)
  })
  it('a barra mostra a certa, a que ainda volta, a de agora e as que faltam', () => {
    let a = responder(novaAula(ponto(l.id), false), false)
    expect(naBarra(a)[0]).toBe('errada')
    a = responder(seguir(a), true)
    expect(naBarra(a).slice(0, 3)).toEqual(['errada', 'certa', 'falta'])
    expect(naBarra(seguir(a)).slice(0, 3)).toEqual(['errada', 'certa', 'agora'])
  })
  it('em qualquer ponto, o que fica na aba abre de novo', () => {
    for (const l of TODAS) {
      let a: Aula = { ...novaAula(ponto(l.id), false), etapa: 'fazer' }
      while (a.etapa !== 'fim') {
        expect(confere(JSON.parse(JSON.stringify(a)))).toBe(true)
        a = responder(a, true, { escolhida: opcoesDe(daVez(a))[0] })
        expect(confere(JSON.parse(JSON.stringify(a))), l.id).toBe(true)
        a = seguir(a)
      }
      expect(confere(JSON.parse(JSON.stringify(a)))).toBe(true)
    }
  })
  it('o que está estragado, ou é de outra versão da lição, não abre', () => {
    const a = novaAula(ponto(l.id), false)
    const ruins: unknown[] = [null, 1, 'x', {}, { ...a, id: 'nao-existe' }, { ...a, etapa: 'x' }, { ...a, itens: a.itens.slice(1) }, { ...a, itens: a.itens.map((i) => ({ ...i, n: 99 })) }, { ...a, itens: a.itens.map((i) => ({ ...i, ordem: [0, 0] })) }]
    ruins.push({ ...a, itens: a.itens.map((i) => ({ ...i, l: UNIDADES[1].licoes[0].id })) }, { ...a, fila: [0, 0] }, { ...a, fila: [99] }, { ...a, fila: [] }, { ...a, vez: null }, { ...a, etapa: 'fim' }, { ...a, vez: { certa: true, escolhida: 'nenhuma destas' } }, { ...a, inicio: null })
    for (const r of ruins) expect(confere(r), JSON.stringify(r)?.slice(0, 80)).toBe(false)
  })
})

describe('o que abre e o que vem depois', () => {
  const tem = (...ids: string[]) => new Map(ids.map((id) => [id, 1]))
  const ids = U.licoes.map((l) => l.id)
  const revisao = idDaRevisao(U.id)
  it('a primeira de cada parte está sempre aberta, e as outras vão na ordem', () => {
    for (const u of UNIDADES) expect(u.licoes.map((l) => aberta(ponto(l.id), tem()))).toEqual(u.licoes.map((_, i) => i === 0))
    expect(aberta(ponto(ids[1]), tem(ids[0]))).toBe(true)
    expect(aberta(ponto(ids[2]), tem(ids[0]))).toBe(false)
    expect(aberta(ponto(ids[0]), tem(...ids))).toBe(true)
  })
  it('a revisão abre com todas as lições feitas', () => {
    expect(aberta(ponto(revisao), tem(...ids.slice(1)))).toBe(false)
    expect(aberta(ponto(revisao), tem(...ids))).toBe(true)
  })
  it('depois de uma lição vem a que falta, depois a revisão, e depois dela a parte acabou', () => {
    expect(seguinteNaParte(ponto(ids[0]), [feita(ids[0])])?.id).toBe(ids[1])
    expect(seguinteNaParte(ponto(ids.at(-1)!), ids.map((id) => feita(id)))?.id).toBe(revisao)
    expect(seguinteNaParte(ponto(revisao), [...ids, revisao].map((id) => feita(id)))).toBeUndefined()
  })
  it('id que não existe não abre nada', () => {
    for (const id of [null, '', 'nada', 'revisao-nada', '__proto__']) expect(pontoDe(id)).toBeUndefined()
    expect(TOTAL_LICOES).toBe(TODAS.length)
  })
})

describe('guardar a lição', () => {
  const p = { modo: U.licoes[0].id, pontos: 54, certas: 7, total: 7 }
  beforeEach(async () => {
    soNaMemoria.clear()
    await banco.partidas.clear()
  })
  const licoes = () => banco.partidas.filter((x) => x.jogo === 'licao').toArray()
  it('uma vez só, também quando a tela abre de novo com ela já terminada', async () => {
    const inicio = Date.now() - 60_000
    expect(await guardarLicao(p, inicio)).toBe(true)
    expect(await guardarLicao(p, inicio)).toBe(true)
    expect(await guardarLicao(p, inicio, true)).toBe(true)
    expect(await licoes()).toMatchObject([{ jogo: 'licao', em: inicio, ...p }])
    expect(soNaMemoria.size).toBe(0)
  })
  it('sem o aparelho guardar, ela fica na memória, uma vez só, e a próxima abre', async () => {
    const sem = vi.spyOn(banco.partidas, 'add').mockRejectedValue(new Error('cheio'))
    expect(await guardarLicao(p, 5)).toBe(false)
    expect(await guardarLicao(p, 5)).toBe(false)
    sem.mockRestore()
    const [chave] = soNaMemoria.keys()
    const l = JSON.parse(soNaMemoria.get(chave)!) as Partida[]
    expect(l).toMatchObject([{ jogo: 'licao', em: 5, ...p }])
    expect(seguinteNaParte(ponto(p.modo), l)?.id).toBe(U.licoes[1].id)
  })
})

describe('o versículo para guardar', () => {
  it.each([
    ['disse: “Bom dia”. E saiu', 'disse: “Bom dia”. E saiu'],
    ['“Bom dia', 'Bom dia'],
    ['Bom dia”', 'Bom dia'],
    ['Bom dia”.', 'Bom dia.'],
    ['Ele disse: “Bom dia', 'Ele disse: Bom dia'],
    ['Voltou. “E quando estava longe, o pai o viu.', 'Voltou. E quando estava longe, o pai o viu.'],
    ['Nada é difícil?” E disse: “Voltarei”.', 'Nada é difícil? E disse: “Voltarei”.'],
    ['Não tenha medo!”.', 'Não tenha medo!'],
    ['‘Bom dia’, disse ele”', '‘Bom dia’, disse ele'],
  ])('%s', (de, para) => expect(semAspasSoltas(de)).toBe(para))
  it('em nenhuma lição sobra aspa sem par', () => {
    for (const { levar } of TODAS) {
      const [l, c, v] = levar.split('.')
      const t = semAspasSoltas(versiculo(l, Number(c), Number(v)))
      const quantas = (x: string) => t.split(x).length - 1
      expect(quantas('“'), levar).toBe(quantas('”'))
    }
  })
})

describe('ir ler e voltar', () => {
  it('a volta abre a mesma lição', () => {
    for (const { id } of TODAS) expect(volta(lerOrigem(`licao.${id}`)!)).toEqual({ rota: '/licao', href: `/licao?l=${id}`, nome: 'Voltar à lição' })
    expect(volta(lerOrigem('quiz')!)).toMatchObject({ rota: '/quiz', href: '/quiz' })
  })
  it('endereço inventado não vira volta', () => {
    for (const de of ['licao.', 'licao.//mal.com', 'licao.a&b', 'quiz.a', 'nada', '__proto__', 'constructor.x']) expect(lerOrigem(de)).toBeUndefined()
  })
})

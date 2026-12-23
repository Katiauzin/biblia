import { describe, expect, it } from 'vitest'
import { soOCodigo } from '@/componentes/sala/Entrada'
import { comoAcabou, comoVaiSer, daPassada, quemAcertou } from '@/componentes/sala/frases'
import { acertarRelogio, ateInsistir, ateOlhar, lerLugar, maisVelha, naPartida, pontosDaSala, type Lugar } from '@/nucleo/naSala'
import type { Linha } from '@/nucleo/sala'

describe('a hora da sala no aparelho', () => {
  it('conta a partir do meio da ida e volta', () => {
    // O pedido saiu às 1000 e voltou às 1200, e o servidor marcava 5100.
    expect(acertarRelogio(null, 1000, 1200, 5100)).toEqual({ desvio: 4000, folga: 100 })
  })
  it('fica com a ida e volta mais rápida', () => {
    const boa = acertarRelogio(null, 1000, 1100, 5050)
    expect(acertarRelogio(boa, 2000, 4000, 7700)).toBe(boa)
    expect(acertarRelogio(boa, 2000, 2040, 6025)).toEqual({ desvio: 4005, folga: 20 })
  })
  it('acerta de novo quando a pessoa muda a hora do aparelho', () => {
    const boa = acertarRelogio(null, 1000, 1100, 5050)
    expect(acertarRelogio(boa, 3_601_000, 3_601_400, 6200)).toEqual({ desvio: 6200 - 3_601_200, folga: 200 })
    // Mudou bem no meio de um pedido: essa conta não serve.
    expect(acertarRelogio(boa, 9000, 1000, 5400)).toBe(boa)
  })
})

describe('de quanto em quanto tempo olhar', () => {
  const m = (fase: 'espera' | 'pergunta' | 'fim', ate = 0) => ({ fase, i: 0, de: 0, ate })
  it('a cada segundo na partida e a cada dois fora dela', () => {
    expect(ateOlhar(m('pergunta', 20_000), 0)).toBe(1000)
    expect(ateOlhar(m('espera'), 0)).toBe(2000)
    expect(ateOlhar(m('fim'), 0)).toBe(2000)
  })
  it('logo depois de uma virada que já tem hora marcada', () => {
    expect(ateOlhar(m('pergunta', 20_000), 19_700)).toBe(330)
  })
  it('depois que o tempo acaba, a resposta tem hora para aparecer: não precisa perguntar toda hora', () => {
    expect(ateOlhar(m('pergunta', 20_000), 20_000)).toBe(500)
    expect(ateOlhar(m('pergunta', 20_000), 21_300)).toBe(230)
    expect(ateOlhar(m('pergunta', 20_000), 21_600)).toBe(250)
  })
  it('uma tela esquecida pergunta menos depois de 5 minutos e para depois de 30', () => {
    const minutos = (n: number) => n * 60_000
    for (const fase of ['espera', 'fim'] as const) {
      expect(ateOlhar(m(fase), 0, minutos(5) - 1)).toBe(2000)
      expect(ateOlhar(m(fase), 0, minutos(5))).toBe(15_000)
      expect(ateOlhar(m(fase), 0, minutos(30) - 1)).toBe(15_000)
      expect(ateOlhar(m(fase), 0, minutos(30))).toBe(Infinity)
    }
    // Durante a partida, ninguém é esquecido.
    expect(ateOlhar(m('pergunta', 20_000), 0, minutos(40))).toBe(1000)
  })
  it('sem resposta, insiste cada vez mais devagar, sem passar de 3 segundos', () => {
    expect([1, 2, 5, 50].map(ateInsistir)).toEqual([600, 1200, 3000, 3000])
  })
  it('uma resposta mais velha que a da tela não vale', () => {
    const tela = { codigo: 'BCDFG', v: 7, agora: 100 }
    expect(maisVelha({ ...tela, v: 6, agora: 200 }, tela)).toBe(true)
    expect(maisVelha({ ...tela, agora: 90 }, tela)).toBe(true)
    expect(maisVelha({ ...tela, agora: 110 }, tela)).toBe(false)
    expect(maisVelha({ ...tela, codigo: 'XXXXX', v: 1 }, tela)).toBe(false)
    expect(maisVelha(tela, null)).toBe(false)
  })
})

describe('o lugar guardado no aparelho', () => {
  const l: Lugar = { codigo: 'BCDFG', id: 'a', chave: 'k', nome: 'Ana', em: 1000, partida: 2, respostas: { 0: 'Noé' } }
  it('vale por um dia', () => {
    expect(lerLugar(JSON.parse(JSON.stringify(l)), 1000 + 86_400_000)).toEqual(l)
    expect(lerLugar(l, 1001 + 86_400_000)).toBeNull()
  })
  it('estragado, é como se não houvesse', () => {
    for (const x of [null, 3, 'a', {}, { ...l, codigo: 'errado' }, { ...l, id: '' }, { ...l, respostas: null }, { ...l, partida: 'um' }, { ...l, em: null }]) expect(lerLugar(x, 2000)).toBeNull()
  })
  it('uma partida nova começa sem respostas', () => {
    expect(naPartida(l, 2)).toBe(l)
    expect(naPartida({ ...l, guardada: true }, 3)).toEqual({ ...l, partida: 3, respostas: {} })
  })
  it('cada acerto vale 3, e jogar vale 10', () => expect([0, 1, 10].map(pontosDaSala)).toEqual([10, 13, 40]))
})

describe('o que a sala diz', () => {
  const linha = (id: string, pontos: number): Linha => ({ id, nome: id, pano: 'semente', pontos, certas: 0, saiu: false })
  it('o fim fala de quem ficou em primeiro', () => {
    const l = [linha('Ana', 30), linha('Beto', 20)]
    expect(comoAcabou(l, 'Ana')).toBe('Você ficou em primeiro!')
    expect(comoAcabou(l, 'Beto')).toBe('Ana ficou em primeiro')
    expect(comoAcabou([linha('Ana', 30), linha('Beto', 30), linha('Cida', 5)], 'Beto')).toBe('Você dividiu o primeiro lugar!')
    expect(comoAcabou([linha('Ana', 30), linha('Beto', 30), linha('Cida', 5)], 'Cida')).toBe('Empate em primeiro lugar')
    expect(comoAcabou([linha('Ana', 0), linha('Beto', 0)], 'Ana')).toBe('Fim da partida')
  })
  it('quem acertou', () => {
    expect(quemAcertou([], false)).toBe('Ninguém acertou desta vez')
    expect(quemAcertou(['Ana'], false)).toBe('Ana acertou')
    expect(quemAcertou(['Ana'], true)).toBe('Ana acertou')
    expect(quemAcertou(['Ana', 'Beto'], false)).toBe('Ana e Beto acertaram')
    expect(quemAcertou(['Ana', 'Beto'], true)).toBe('Todos acertaram')
    expect(quemAcertou(['Ana', 'Beto', 'Cida'], false)).toBe('3 acertaram')
  })
  it('os pontos da partida anterior, para quem não viu o fim', () => {
    expect(daPassada({ certas: 3, total: 5, guardou: true, em: 0 })).toBe('Na partida anterior, você acertou 3 de 5. Os pontos já entraram no seu nível.')
    expect(daPassada({ certas: 3, total: 5, guardou: false, em: 0 })).toBe('Na partida anterior, você acertou 3 de 5. Este aparelho não deixou guardar os pontos.')
  })
  it('o nível só aparece quando a pessoa escolheu um', () => {
    expect(comoVaiSer({ quantas: 10, segundos: 20 })).toBe('10 perguntas de 20\u00a0segundos')
    expect(comoVaiSer({ quantas: 5, segundos: 15, nivel: 'facil' })).toBe('5 perguntas de 15\u00a0segundos, nível fácil')
  })
  it('entende o código colado de vários jeitos', () => {
    expect(soOCodigo('bcd-fg ')).toBe('BCDFG')
    expect(soOCodigo('Vamos jogar? https://exemplo.com/sala?c=BCDFG')).toBe('BCDFG')
  })
})

import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lerEndereco } from '@/componentes/leitura/endereco'
import { TRADUCAO } from '@/dados/biblia'
import { criarVoz, dividir, escolherVoz, type Fala } from '@/dados/voz'
import { LETRA_MAX, LETRA_MIN, limparAjustes, PADRAO, TAMANHOS } from '@/nucleo/ajustes'
import { perguntaDoCapitulo, tempoDeLeitura, tipoDoCapitulo } from '@/nucleo/leitura'
import { LIVROS } from '@/nucleo/livros'
import { enderecoLeitura, totalCapitulos } from '@/nucleo/referencia'
import { pesosDoCapitulo, textoDe } from '@/nucleo/texto'
import type { Livro } from '@/nucleo/tipos'
import { lerTrecho } from '@/nucleo/trecho'
import perguntas from '../../conteudo/perguntas-abertas.json'

const livro = (id: string) => JSON.parse(readFileSync(`public/biblia/blivre/${TRADUCAO.versao}/${id}.json`, 'utf8')) as Livro

describe('endereço da leitura', () => {
  it('aceita livro, capítulo e versículo', () => {
    expect(lerEndereco('JHN', '3', '16')).toEqual({ tipo: 'ok', l: 'JHN', c: 3, vs: [16] })
    expect(lerEndereco('jhn', '3', null)).toEqual({ tipo: 'ok', l: 'JHN', c: 3 })
    expect(lerEndereco('JHN', null, null)).toEqual({ tipo: 'ok', l: 'JHN' })
  })
  it.each([
    ['2-4', [2, 3, 4]],
    ['14,2-4', [2, 3, 4, 14]],
    ['2-4,3-5', [2, 3, 4, 5]],
    ['4-4', [4]],
    // o que passa do fim do capítulo, ou segue no próximo, vai até o fim deste
    ['34-99', [34, 35, 36]],
    ['35-4:2', [35, 36]],
    ['35-4.2', [35, 36]],
    // de trás para a frente, vale o primeiro
    ['4-2', [4]],
  ])('aceita o trecho %s', (v, vs) => expect(lerEndereco('JHN', '3', v)).toEqual({ tipo: 'ok', l: 'JHN', c: 3, vs }))
  it('lê de volta o que enderecoLeitura monta', () => {
    for (const ref of ['JHN.3', 'JHN.3.16', 'PSA.119.89-176', 'GEN.6.14,17-18,22']) {
      const t = lerTrecho(ref)!
      const q = new URLSearchParams(enderecoLeitura(t).split('?')[1])
      const { vs = [] } = lerEndereco(q.get('l'), q.get('c'), q.get('v')) as { vs?: number[] }
      expect(vs).toEqual(t.vs)
    }
  })
  it('explica o que existe quando o número passa do fim', () => {
    expect(lerEndereco('JHN', '99', null)).toMatchObject({ tipo: 'erro', l: 'JHN', titulo: 'João tem 21 capítulos', texto: 'O capítulo 99 não existe neste livro.' })
    expect(lerEndereco('JUD', '2', null)).toMatchObject({ titulo: 'Judas tem 1 capítulo' })
    expect(lerEndereco('JHN', '3', '99')).toEqual({ tipo: 'ok', l: 'JHN', c: 3, aviso: 'João 3 tem 36 versículos.' })
  })
  it('não aceita livro nem número estranho', () => {
    expect(lerEndereco(null, '3', null).tipo).toBe('erro')
    expect(lerEndereco('XYZ', '1', null).tipo).toBe('erro')
    for (const c of ['0', '-1', '1.5', 'abc', '3a', '1e2', ' ']) expect(lerEndereco('JHN', c, null)).toMatchObject({ tipo: 'erro', l: 'JHN' })
    for (const v of ['0', 'x', '-3', '99', '37-40', '2-', '2-4,99', '2-4,x', '1-99999']) expect(lerEndereco('JHN', '3', v)).toMatchObject({ tipo: 'ok', c: 3, aviso: expect.any(String) })
  })
})

describe('texto em pedaços para a voz', () => {
  it('nenhum versículo passa do limite, e nada se perde', () => {
    for (const id of ['EST', 'PSA', 'JHN', 'MRK'])
      for (const cap of livro(id).capitulos)
        for (const x of cap.versos) {
          const texto = textoDe(x)
          const p = dividir(texto)
          expect(Math.max(...p.map((t) => t.length))).toBeLessThanOrEqual(160)
          expect(p.join(' ').replace(/\s+/g, ' ')).toBe(texto.replace(/\s+/g, ' '))
        }
  })
  it('prefere cortar no fim da frase, depois na vírgula, nunca na palavra', () => {
    expect(dividir('Uma frase curta. Outra frase bem maior aqui.', 30)).toEqual(['Uma frase curta.', 'Outra frase bem maior aqui.'])
    expect(dividir('uma parte comprida, outra parte comprida', 30)).toEqual(['uma parte comprida,', 'outra parte comprida'])
    expect(dividir('palavras sem nenhuma pontuacao aqui', 20)).toEqual(['palavras sem nenhuma', 'pontuacao aqui'])
    expect(dividir('')).toEqual([])
  })
})

describe('observação no fim das cartas', () => {
  it('fecha o versículo: depois dela só vem a nota que fala dela', () => {
    let quantas = 0
    for (const { id } of TRADUCAO.livros)
      for (const cap of livro(id).capitulos)
        for (const x of cap.versos) {
          const i = x.p.findIndex((p) => typeof p === 'object' && 'o' in p)
          if (i < 0) continue
          quantas++
          expect(x).toBe(cap.versos.at(-1))
          expect(x.p.slice(i + 1).every((p) => typeof p === 'object' && 'n' in p)).toBe(true)
        }
    expect(quantas).toBe(14)
  })
})

const nova = (name: string, lang: string, localService: boolean) => ({ name, lang, localService }) as SpeechSynthesisVoice

describe('escolha da voz', () => {
  const [en, br, brRede, pt] = [nova('en', 'en-US', true), nova('br', 'pt_BR', true), nova('brRede', 'pt-BR', false), nova('pt', 'pt-PT', true)]
  it('prefere a do Brasil guardada no aparelho', () => {
    expect(escolherVoz([en, pt, brRede, br])).toBe(br)
    expect(escolherVoz([en, pt, brRede])).toBe(brRede)
    expect(escolherVoz([en])).toBeNull()
  })
  it('sem internet, só confia na que está no aparelho', () => expect(escolherVoz([brRede, pt], false)).toBe(pt))
})

describe('leitura em voz alta', () => {
  let s: { speaking: boolean; pending: boolean; paused: boolean; vozes: SpeechSynthesisVoice[]; ditas: SpeechSynthesisUtterance[]; getVoices: () => SpeechSynthesisVoice[]; speak: (u: SpeechSynthesisUtterance) => void; cancel: () => void; resume: () => void }
  let falas: Fala[]
  let falhou: string[]
  const versos = [
    { v: 1, texto: 'um' },
    { v: 2, texto: `${'dois '.repeat(50)}fim` },
    { v: 3, texto: 'tres' },
  ]
  const ultima = () => s.ditas.at(-1)!
  const acabar = () => {
    s.speaking = false
    ultima().onend!(new Event('end') as SpeechSynthesisEvent)
  }
  const errar = () => {
    s.speaking = false
    ultima().onerror!(new Event('error') as SpeechSynthesisErrorEvent)
  }
  const criar = () => criarVoz({ aoMudar: (f) => falas.push(f), aoFalhar: (m) => falhou.push(m) })

  beforeEach(() => {
    vi.useFakeTimers()
    falas = []
    falhou = []
    s = {
      speaking: false,
      pending: false,
      paused: false,
      vozes: [nova('br', 'pt-BR', true)],
      ditas: [],
      getVoices: () => s.vozes,
      speak(u) {
        s.speaking = true
        s.ditas.push(u)
      },
      cancel() {
        s.speaking = false
      },
      resume() {},
    }
    vi.stubGlobal('speechSynthesis', s)
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      constructor(readonly text: string) {}
    })
    vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }))
    vi.stubGlobal('navigator', { onLine: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('lê um versículo por vez, a partir do escolhido, e termina sozinha', async () => {
    const voz = criar()
    await voz.tocar(versos, 2, 1.25)
    expect(falas.at(-1)).toMatchObject({ estado: 'falando', v: 2, ja: 0 })
    expect(ultima().rate).toBe(1.25)
    acabar()
    expect(falas.at(-1)!.v).toBe(2)
    expect(falas.at(-1)!.ja).toBeGreaterThan(0.4)
    acabar()
    expect(falas.at(-1)!.v).toBe(3)
    acabar()
    expect(falas.at(-1)).toMatchObject({ estado: 'parada', v: null })
    expect(s.ditas.map((u) => u.text).join(' ')).toBe(`${versos[1].texto} tres`)
  })
  it('pausa e continua do mesmo ponto, sem ouvir avisos da fala cancelada', async () => {
    const voz = criar()
    await voz.tocar(versos, 1, 1)
    acabar()
    const antiga = ultima()
    voz.pausar()
    antiga.onend!(new Event('end') as SpeechSynthesisEvent)
    expect(falas.at(-1)).toMatchObject({ estado: 'pausada', v: 2 })
    voz.continuar()
    expect(falas.at(-1)).toMatchObject({ estado: 'falando', v: 2 })
    expect(ultima().text).toBe(antiga.text)
  })
  it('mudar a velocidade recomeça o pedaço na nova velocidade', async () => {
    const voz = criar()
    await voz.tocar(versos, 1, 1)
    voz.mudarRitmo(0.8)
    vi.advanceTimersByTime(100)
    expect(s.ditas.map((u) => [u.text, u.rate])).toEqual([['um', 1], ['um', 0.8]])
  })
  it('espera a lista de vozes que chega depois', async () => {
    s.vozes = []
    const voz = criar()
    const p = voz.tocar(versos, 1, 1)
    expect(falas.at(-1)!.estado).toBe('preparando')
    s.vozes = [nova('br', 'pt-BR', true)]
    await vi.advanceTimersByTimeAsync(200)
    await p
    expect(falas.at(-1)!.estado).toBe('falando')
  })
  it('avisa quando não há voz em português ou o navegador não fala', async () => {
    s.vozes = [nova('en', 'en-US', true)]
    await criar().tocar(versos, 1, 1)
    expect(falhou).toEqual(['sem-voz'])
    expect(falas.at(-1)!.estado).toBe('parada')
    vi.stubGlobal('speechSynthesis', undefined)
    await criar().tocar(versos, 1, 1)
    expect(falhou).toEqual(['sem-voz', 'sem-suporte'])
  })
  it('parar enquanto espera as vozes não começa a falar depois', async () => {
    s.vozes = []
    const voz = criar()
    const p = voz.tocar(versos, 1, 1)
    voz.parar()
    s.vozes = [nova('br', 'pt-BR', true)]
    await vi.advanceTimersByTimeAsync(3000)
    await p
    expect(s.ditas).toHaveLength(0)
  })
  it('falha no meio: tenta de novo, tenta outra voz, depois pausa e deixa continuar', async () => {
    const reserva = nova('reserva', 'pt-PT', true)
    s.vozes.push(reserva)
    const voz = criar()
    await voz.tocar(versos, 1, 1)
    acabar()
    errar()
    expect(ultima().voice).not.toBe(reserva)
    errar()
    expect(ultima().voice).toBe(reserva)
    errar()
    expect(falas.at(-1)).toMatchObject({ estado: 'pausada', v: 2, falhou: true })
    voz.continuar()
    expect(falas.at(-1)).toMatchObject({ estado: 'falando', v: 2, falhou: false })
  })
  it('voz que se cala sem avisar, como na tela bloqueada, volta a ler o pedaço', async () => {
    const voz = criar()
    await voz.tocar(versos, 1, 1)
    Object.assign(document, { hidden: true })
    s.speaking = false
    vi.advanceTimersByTime(60_000)
    expect(s.ditas).toHaveLength(1)
    Object.assign(document, { hidden: false })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(s.ditas.map((u) => u.text)).toEqual(['um', 'um'])
    voz.parar()
    expect(falas.at(-1)!.estado).toBe('parada')
  })
  it('volta um versículo, do começo dele, mesmo antes de onde a leitura começou', async () => {
    const voz = criar()
    await voz.tocar(versos, 3, 1)
    voz.voltar()
    vi.advanceTimersByTime(100)
    expect(falas.at(-1)).toMatchObject({ estado: 'falando', v: 2, ja: 0 })
    // no segundo pedaço do 2, volta para o 1, e não para o começo do 2
    acabar()
    expect(falas.at(-1)!.ja).toBeGreaterThan(0)
    voz.voltar()
    vi.advanceTimersByTime(100)
    expect(ultima().text).toBe('um')
    // antes do primeiro não há nada: ele recomeça
    voz.voltar()
    vi.advanceTimersByTime(100)
    expect(falas.at(-1)).toMatchObject({ estado: 'falando', v: 1 })
    expect(s.ditas.slice(-2).map((u) => u.text)).toEqual(['um', 'um'])
  })
  it('voltar com a leitura em pausa já lê; com ela parada, não faz nada', async () => {
    const voz = criar()
    voz.voltar()
    expect(falas).toEqual([])
    await voz.tocar(versos, 3, 1)
    voz.pausar()
    voz.voltar()
    expect(falas.at(-1)).toMatchObject({ estado: 'falando', v: 2 })
  })
  it('repete o capítulo, até a pessoa desligar', async () => {
    const voz = criar()
    await voz.tocar(versos, 3, 1)
    voz.repetir([1, 2, 3])
    expect(falas.at(-1)).toMatchObject({ v: 3, repetiu: false })
    acabar()
    expect(falas.at(-1)).toMatchObject({ estado: 'falando', v: 1, repetiu: true })
    voz.repetir([])
    acabar()
    acabar()
    acabar()
    expect(falas.at(-1)!.v).toBe(3)
    acabar()
    expect(falas.at(-1)!.estado).toBe('parada')
    // a leitura seguinte começa sem repetir
    await voz.tocar(versos, 3, 1)
    expect(falas.at(-1)).toMatchObject({ v: 3, repetiu: false })
    acabar()
    expect(falas.at(-1)!.estado).toBe('parada')
  })
  it('repete só o trecho escolhido, mesmo salteado, e voltar não sai dele', async () => {
    const voz = criar()
    await voz.tocar(versos, 1, 1)
    voz.repetir([1, 3])
    acabar()
    expect(falas.at(-1)!.v).toBe(3)
    voz.voltar()
    vi.advanceTimersByTime(100)
    expect(falas.at(-1)!.v).toBe(1)
    acabar()
    acabar()
    expect(falas.at(-1)!.v).toBe(1)
  })
  it('quem já passou do trecho volta para ele na hora de repetir', async () => {
    const voz = criar()
    await voz.tocar(versos, 3, 1)
    voz.repetir([1])
    vi.advanceTimersByTime(100)
    expect(falas.at(-1)).toMatchObject({ estado: 'falando', v: 1 })
    expect(ultima().text).toBe('um')
    // em pausa, muda de lugar e continua em pausa
    voz.repetir([])
    voz.pausar()
    voz.repetir([3])
    expect(falas.at(-1)).toMatchObject({ estado: 'pausada', v: 3 })
    voz.continuar()
    expect(ultima().text).toBe('tres')
  })
})

describe('tempo de leitura', () => {
  const letras = (id: string, c: number) => pesosDoCapitulo(livro(id).capitulos[c - 1]).reduce((a, b) => a + b, 0)
  it('diz uns minutos, sem fingir que é exato', () => {
    expect(tempoDeLeitura(letras('JHN', 3))).toBe('Uns 4 minutos de leitura')
    expect(tempoDeLeitura(letras('PSA', 119))).toBe('Uns 14 minutos de leitura')
    expect(tempoDeLeitura(letras('PSA', 23))).toBe('Mais ou menos 1 minuto de leitura')
    expect(tempoDeLeitura(letras('PSA', 117))).toBe('Menos de 1 minuto de leitura')
  })
})

describe('pergunta do fim do capítulo', () => {
  it('segue o tipo do livro', () => {
    for (const [l, c, tipo] of [
      ['GEN', 1, 'historia'],
      ['RUT', 2, 'historia'],
      ['PSA', 23, 'oracao'],
      ['LAM', 3, 'oracao'],
      ['PRO', 3, 'sabedoria'],
      ['ISA', 55, 'ensino'],
      ['JON', 1, 'historia'],
      ['ACT', 2, 'historia'],
      ['ROM', 8, 'ensino'],
      // partes que são de outro tipo dentro do livro
      ['EXO', 14, 'historia'],
      ['EXO', 20, 'ensino'],
      ['MAT', 4, 'historia'],
      ['MAT', 5, 'ensino'],
      ['JHN', 17, 'oracao'],
      ['JOB', 1, 'historia'],
      ['JOB', 28, 'sabedoria'],
    ] as const)
      expect([l, c, tipoDoCapitulo(l, c)]).toEqual([l, c, tipo])
  })
  it('todo capítulo tem a sua, e ela muda no capítulo seguinte e no outro dia', () => {
    for (const { id } of LIVROS)
      for (let c = 1; c <= totalCapitulos(id); c++) {
        const tipo = tipoDoCapitulo(id, c)
        const p = perguntaDoCapitulo(id, c, 20_000, perguntas)
        expect([...perguntas[tipo], ...perguntas.qualquer]).toContain(p)
        expect(perguntaDoCapitulo(id, c, 20_001, perguntas)).not.toBe(p)
        if (c > 1 && tipoDoCapitulo(id, c - 1) === tipo) expect(perguntaDoCapitulo(id, c - 1, 20_000, perguntas)).not.toBe(p)
      }
  })
})

describe('tamanhos prontos', () => {
  it('do menor para o maior, dentro do que o controle fino alcança', () => {
    const letras = TAMANHOS.map((t) => t.letra)
    expect(letras).toEqual([...letras].sort((a, b) => a - b))
    expect(letras[0]).toBeGreaterThanOrEqual(LETRA_MIN)
    expect(letras.at(-1)).toBeLessThanOrEqual(LETRA_MAX)
    for (const t of TAMANHOS) expect(t.linha).toBeGreaterThanOrEqual(1.5)
  })
  it('o padrão é o de sempre, e quem já tinha escolhido a letra fica com ela', () => {
    expect(TAMANHOS.find((t) => t.id === PADRAO.tamanho)).toMatchObject({ letra: PADRAO.letra, linha: 1.68, margem: 24 })
    expect(limparAjustes({ tema: 'escuro', letra: 26, corrido: true })).toMatchObject({ tema: 'escuro', letra: 26, corrido: true, tamanho: 'padrao' })
    expect(limparAjustes({ tamanho: 'grande', letra: 28 })).toMatchObject({ tamanho: 'grande', letra: 28 })
    expect(limparAjustes({ tamanho: 'enorme' }).tamanho).toBe('padrao')
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lerAjustes, mudarAjustes, PADRAO } from '@/dados/ajustes'
import { apagarTudo, guardarArquivo, importar, lerArquivo, lerGuardado } from '@/dados/backup'
import { banco, NOTA_MAX } from '@/dados/banco'
import { BackupInvalido, diferencas, juntar, lerBackup, montarBackup, NADA, nomeDoArquivo, TAMANHO_MAX, type Backup } from '@/nucleo/backup'
import type { Guardado } from '@/nucleo/guardados'

const AGORA = Date.parse('2026-12-22T15:00:00Z')
const DIA = 86_400_000
const ontem = AGORA - DIA
const HOJE = Math.floor(AGORA / DIA)

const cheio: Guardado = {
  marcacoes: [
    { ref: 'JHN.3.16', cor: 'verde', em: ontem },
    { ref: 'PSA.23.1', cor: 'amarelo', em: ontem + 1 },
  ],
  favoritos: [{ ref: 'JHN.3.16', em: ontem }],
  notas: [{ ref: 'ROM.8.28', texto: 'uma ideia\n\ncom <b>dois</b> parágrafos & "aspas"', em: ontem }],
  posicoes: [{ livro: 'JHN', c: 15, v: 9, em: ontem }],
  leituras: [{ cap: 'JHN.3', em: ontem }],
  respostas: [{ id: 'reis-001', em: ontem, tema: 'reis', nivel: 'facil', certa: true }],
  partidas: [
    { jogo: 'quiz', em: ontem, dia: HOJE - 1, modo: 'dia', pontos: 60, certas: 4, total: 5 },
    { jogo: 'quem', em: ontem, dia: HOJE - 1, pontos: 18, certas: 2, total: 3, poucasDicas: 1 },
  ],
  vistos: [{ item: 'quem/davi', em: ontem }],
  dias: [{ dia: HOJE - 1, em: ontem }],
  planos: [{ id: 'nt90', inicio: HOJE - 3, depois: ['MAT.2'], em: ontem }],
  lidosNoPlano: [{ plano: 'nt90', t: 'MAT.1', em: ontem }],
}
const so = (parte: Partial<Guardado>): Guardado => ({ ...NADA, ...parte })
const backup = (g: Guardado = cheio) => montarBackup(g, { ...PADRAO, tema: 'escuro' }, new Date(AGORA))
/** Um arquivo com qualquer coisa dentro, certa ou errada. */
const arquivo = (mexer: (b: Backup & Record<string, unknown>) => void) => {
  const b = JSON.parse(JSON.stringify(backup()))
  mexer(b)
  return JSON.stringify(b)
}
const ler = (texto: string) => lerBackup(texto, AGORA)
const motivo = (texto: string) => {
  try {
    ler(texto)
  } catch (e) {
    if (e instanceof BackupInvalido) return e.message
    throw e
  }
  return 'aceitou'
}

describe('fazer', () => {
  it('sai e volta igual', () => {
    const b = backup()
    expect(Object.keys(b)).toEqual(['formato', 'app', 'criadoEm', 'dados'])
    expect(Object.keys(b.dados).sort()).toEqual(['ajustes', 'dias', 'favoritos', 'leituras', 'lidosNoPlano', 'marcacoes', 'notas', 'partidas', 'planos', 'posicoes', 'respostas', 'vistos'])
    expect(ler(JSON.stringify(b))).toEqual({ criadoEm: AGORA, guardado: cheio, ajustes: { ...PADRAO, tema: 'escuro' }, ignorados: 0, datasAcertadas: 0 })
  })
  it('usa a data do aparelho no nome', () => {
    expect(nomeDoArquivo(new Date(2026, 0, 5, 23, 59))).toBe('grao-a-grao-2026-01-05.json')
  })
})

describe('arquivo que não serve', () => {
  const OUTRO = 'Este arquivo não é um backup do Grão a Grão.'
  const INCOMPLETO = 'Este backup está incompleto. O arquivo pode ter sido cortado ou alterado.'

  it('vazio, que não é JSON ou de outro app', () => {
    expect(motivo('')).toBe('Este arquivo está vazio.')
    expect(motivo(' \n')).toBe('Este arquivo está vazio.')
    for (const t of ['<html></html>', 'null', '3', '[]', '"grao"', '{}', '{"app":"outro","formato":1}', '{"__proto__":{"app":"grao-a-grao","formato":1}}', '['.repeat(200_000)]) expect(motivo(t)).toBe(OUTRO)
  })
  it('cortado em qualquer ponto', () => {
    const t = JSON.stringify(backup())
    for (let i = 40; i < t.length; i++) expect(motivo(t.slice(0, i))).toBe(INCOMPLETO)
  })
  it('de formato mais novo', () => {
    expect(motivo(arquivo((b) => Object.assign(b, { formato: 2, dados: 'outra coisa' })))).toBe('Este backup é de uma versão mais nova do app. Atualize o app e tente de novo.')
  })
  it('com a estrutura errada', () => {
    const ruins: ((b: Backup & Record<string, unknown>) => void)[] = [
      (b) => Object.assign(b, { formato: '1' }),
      (b) => Object.assign(b, { formato: 0 }),
      (b) => Object.assign(b, { dados: null }),
      (b) => Object.assign(b, { dados: [] }),
      (b) => Object.assign(b, { criadoEm: 'ontem' }),
      (b) => Object.assign(b, { criadoEm: AGORA }),
      (b) => Object.assign(b.dados, { marcacoes: {} }),
      (b) => Object.assign(b.dados, { notas: 'texto' }),
      (b) => Object.assign(b.dados, { ajustes: null }),
      (b) => Reflect.deleteProperty(b.dados, 'leituras'),
    ]
    for (const r of ruins) expect(motivo(arquivo(r))).toBe(INCOMPLETO)
  })
  it('sem nada para trazer', () => {
    expect(motivo(JSON.stringify(backup(NADA)))).toBe('Este backup não traz nada que dê para guardar.')
    expect(motivo(arquivo((b) => Object.assign(b.dados, { ...NADA, favoritos: [{ ref: 'JHN.99.1', em: ontem }] })))).toBe('Este backup não traz nada que dê para guardar.')
  })
  it('grande demais nem é lido', async () => {
    const f = { size: TAMANHO_MAX + 1, text: vi.fn() } as unknown as File
    await expect(lerArquivo(f)).rejects.toThrow('grande demais')
    expect(f.text).not.toHaveBeenCalled()
  })
  it('que o aparelho não consegue abrir', async () => {
    const f = { size: 10, text: () => Promise.reject(new DOMException('', 'NotReadableError')) } as unknown as File
    await expect(lerArquivo(f)).rejects.toBeInstanceOf(BackupInvalido)
  })
})

describe('item com defeito fica de fora e é contado', () => {
  const com = (dados: Record<string, unknown[]>) => ler(arquivo((b) => Object.entries(dados).forEach(([t, l]) => (b.dados as unknown as Record<string, unknown[]>)[t].push(...l))))

  it('anotação de um trecho ou do capítulo inteiro passa; marcação, não', () => {
    const r = com({
      marcacoes: [{ ref: 'JHN.3', cor: 'azul', em: ontem }, { ref: 'JHN.3.16-18', cor: 'azul', em: ontem }],
      notas: [{ ref: 'JHN.3', texto: 'capítulo', em: ontem }, { ref: 'JHN.3.17,16,18', texto: 'trecho', em: ontem }],
    })
    expect(r.guardado.marcacoes).toEqual(cheio.marcacoes)
    expect(r.guardado.notas).toEqual([...cheio.notas, { ref: 'JHN.3', texto: 'capítulo', em: ontem }, { ref: 'JHN.3.16-18', texto: 'trecho', em: ontem }])
    expect(r.ignorados).toBe(2)
  })

  it('versículo, capítulo ou livro que não existe', () => {
    const refs = ['JHN.3.37', 'JHN.0.1', 'JHN.3.0', 'XXX.1.1', 'jhn.3.16', 'JHN.99', '', 'JHN.3.16 ', '__proto__.1.1', 'JHN.-3.16', null, 3, {}]
    const r = com({
      marcacoes: refs.map((ref) => ({ ref, cor: 'azul', em: ontem })),
      favoritos: refs.map((ref) => ({ ref, em: ontem })),
      notas: refs.map((ref) => ({ ref, texto: 'a', em: ontem })),
      posicoes: [{ livro: 'JHN', c: 22, v: 1, em: ontem }, { livro: 'JHN', c: 3, v: 1.5, em: ontem }, { livro: 'JHN', c: '3', v: 1, em: ontem }, { livro: 'XXX', c: 1, v: 1, em: ontem }],
      leituras: [{ cap: 'JHN.22', em: ontem }, { cap: 'JHN', em: ontem }, { cap: 3, em: ontem }],
    })
    expect(r.guardado).toEqual(cheio)
    expect(r.ignorados).toBe(refs.length * 3 + 7)
  })
  it('tipos trocados', () => {
    const r = com({
      marcacoes: [null, 'texto', [], { ref: 'GEN.1.1', cor: 'roxo', em: ontem }, { ref: 'GEN.1.1', cor: 'constructor', em: ontem }, { ref: 'GEN.1.1', cor: 'azul' }, { ref: 'GEN.1.1', cor: 'azul', em: '5' }, { ref: 'GEN.1.1', cor: 'azul', em: null }],
      notas: [{ ref: 'GEN.1.1', texto: 5, em: ontem }, { ref: 'GEN.1.1', texto: '  ', em: ontem }, { ref: 'GEN.1.1', texto: 'x'.repeat(NOTA_MAX + 1), em: ontem }],
    })
    expect(r.guardado).toEqual(cheio)
    expect(r.ignorados).toBe(11)
  })
  it('campos a mais e __proto__ não passam', () => {
    const texto = JSON.stringify(backup()).replace('{"ref":"JHN.3.16","cor":"verde"', '{"__proto__":{"mau":1},"constructor":1,"extra":"x","ref":"JHN.3.16","cor":"verde"')
    expect(texto).toContain('__proto__')
    const r = ler(texto)
    expect(r.guardado).toEqual(cheio)
    expect(Object.keys(r.guardado.marcacoes[0]).sort()).toEqual(['cor', 'em', 'ref'])
    expect(({} as Record<string, unknown>).mau).toBeUndefined()
  })
  it('código com zeros à esquerda vira o código certo, sem repetir', () => {
    const r = com({ favoritos: [{ ref: 'JHN.03.016', em: ontem - 5 }] })
    expect(r.guardado.favoritos).toEqual(cheio.favoritos)
  })
  it('HTML na anotação continua sendo só texto', () => {
    const r = ler(arquivo((b) => (b.dados.notas[0].texto = '<img src=x onerror=alert(1)>')))
    expect(r.guardado.notas[0].texto).toBe('<img src=x onerror=alert(1)>')
  })
  it('ajustes estranhos voltam ao padrão', () => {
    expect(ler(arquivo((b) => Object.assign(b.dados.ajustes, { tema: 'rosa', letra: 999, x: 1 }))).ajustes).toEqual({ ...PADRAO, letra: 34 })
  })
})

describe('jogos e planos', () => {
  const com = (t: string, itens: unknown[]) => ler(arquivo((b) => (b.dados as unknown as Record<string, unknown[]>)[t].push(...itens)))
  it('um backup de antes dos jogos continua entrando', () => {
    const r = ler(arquivo((b) => ['respostas', 'partidas', 'vistos', 'dias', 'planos', 'lidosNoPlano'].forEach((t) => Reflect.deleteProperty(b.dados, t))))
    expect(r.ignorados).toBe(0)
    expect(r.guardado).toEqual({ ...cheio, respostas: [], partidas: [], vistos: [], dias: [], planos: [], lidosNoPlano: [] })
  })
  it('lista dos jogos estragada recusa o arquivo', () => {
    expect(motivo(arquivo((b) => Object.assign(b.dados, { partidas: {} })))).toContain('incompleto')
  })
  it.each<[string, unknown[]]>([
    ['respostas', [{ id: 'reis-1', em: ontem, tema: 'reis', nivel: 'facil', certa: true }, { id: 'reis-001', em: ontem, tema: 'x', nivel: 'facil', certa: true }, { id: 'reis-001', em: ontem, tema: 'reis', nivel: 'facil', certa: 'sim' }]],
    ['partidas', [{ jogo: 'x', em: ontem, dia: HOJE, pontos: 1, certas: 1, total: 1 }, { jogo: 'quiz', em: ontem, dia: HOJE, pontos: -5, certas: 1, total: 1 }, { jogo: 'quiz', em: ontem, dia: HOJE, pontos: 5, certas: 2, total: 1 }, { jogo: 'quiz', em: ontem, dia: HOJE + 900, pontos: 5, certas: 1, total: 1 }]],
    ['vistos', [{ item: 'davi', em: ontem }, { item: 'quem/<b>', em: ontem }]],
    ['dias', [{ dia: 1, em: ontem }, { dia: HOJE + 0.5, em: ontem }, { dia: HOJE + 30, em: ontem }]],
    ['planos', [{ id: 'x', inicio: HOJE, depois: [], em: ontem }, { id: 'ano', inicio: '1', depois: [], em: ontem }, { id: 'ano', inicio: HOJE, em: ontem }]],
    ['lidosNoPlano', [{ plano: 'ano', t: 'GEN.99', em: ontem }, { plano: 'x', t: 'GEN.1', em: ontem }]],
  ])('defeito em %s fica de fora e é contado', (t, itens) => {
    const r = com(t, itens)
    expect(r.guardado).toEqual(cheio)
    expect(r.ignorados).toBe(itens.length)
  })
  it('trecho estragado em "ler depois" sai sem derrubar o plano', () => {
    const r = com('planos', [{ id: 'ano', inicio: HOJE, depois: ['GEN.1', 'GEN.99', 5, 'GEN.1'], em: ontem }])
    expect(r.guardado.planos[1]).toEqual({ id: 'ano', inicio: HOJE, depois: ['GEN.1'], em: ontem })
  })
  it('juntar soma, sem contar a mesma resposta ou partida duas vezes', () => {
    const outro = so({
      respostas: [cheio.respostas[0], { ...cheio.respostas[0], em: ontem + 9, certa: false }],
      partidas: [cheio.partidas[0], { ...cheio.partidas[0], em: ontem + 9 }],
      dias: [{ dia: HOJE - 1, em: ontem + 9 }, { dia: HOJE, em: AGORA }],
      planos: [{ id: 'nt90', inicio: HOJE, depois: [], em: AGORA }],
    })
    const g = juntar(cheio, outro).guardado
    expect(g.respostas).toHaveLength(2)
    expect(g.partidas).toHaveLength(3)
    expect(g.dias).toEqual([{ dia: HOJE - 1, em: ontem }, { dia: HOJE, em: AGORA }])
    expect(g.planos).toEqual(outro.planos)
    expect(diferencas(g, juntar(g, outro).guardado)).toEqual([])
    expect(diferencas(g, juntar(g, cheio).guardado)).toEqual([])
  })
})

describe('datas impossíveis', () => {
  const comData = (em: number, criadoEm?: string) =>
    ler(
      arquivo((b) => {
        b.dados.favoritos[0].em = em
        if (criadoEm) b.criadoEm = criadoEm
      }),
    )
  it('o item fica, com a data do backup', () => {
    for (const em of [0, -1, 1000, AGORA + 40 * DIA, 8.64e15, Number.MAX_VALUE]) {
      const r = comData(em)
      expect(r.guardado.favoritos).toEqual([{ ref: 'JHN.3.16', em: AGORA }])
      expect(r).toMatchObject({ ignorados: 0, datasAcertadas: 1 })
    }
  })
  it('backup com data no futuro perde a data, mas não os itens', () => {
    const r = comData(AGORA + 900 * DIA, '2029-01-01T00:00:00Z')
    expect(r.criadoEm).toBeNull()
    expect(r.guardado.favoritos[0].em).toBeLessThan(ontem)
    expect(r.guardado.marcacoes).toEqual(cheio.marcacoes)
  })
  it('o mesmo arquivo, lido meses depois, dá o mesmo resultado', () => {
    const t = arquivo((b) => (b.dados.favoritos[0].em = AGORA + 40 * DIA))
    expect(lerBackup(t, AGORA + 90 * DIA).guardado).toEqual(ler(t).guardado)
  })
})

describe('juntar', () => {
  const nota = (texto: string, em = ontem) => so({ notas: [{ ref: 'JHN.3.16', texto, em }] })
  const texto = (a: string, b: string, quando = [1, 2]) => juntar(nota(a, quando[0]), nota(b, quando[1])).guardado.notas[0].texto

  it('marcação, favorito e posição: vale a mais recente', () => {
    const a = so({ marcacoes: [{ ref: 'JHN.3.16', cor: 'azul', em: 5 }], favoritos: [{ ref: 'JHN.3.16', em: 5 }], posicoes: [{ livro: 'JHN', c: 1, v: 1, em: 5 }] })
    const b = so({ marcacoes: [{ ref: 'JHN.3.16', cor: 'rosa', em: 9 }], favoritos: [{ ref: 'JHN.3.16', em: 9 }], posicoes: [{ livro: 'JHN', c: 7, v: 2, em: 9 }] })
    expect(juntar(a, b).guardado).toEqual(b)
    expect(juntar(b, a).guardado).toEqual(b)
  })
  it('na mesma hora, fica a do aparelho', () => {
    const a = so({ marcacoes: [{ ref: 'JHN.3.16', cor: 'azul', em: 5 }] })
    expect(juntar(a, so({ marcacoes: [{ ref: 'JHN.3.16', cor: 'rosa', em: 5 }] })).guardado).toEqual(a)
  })
  it('capítulo lido guarda a data mais antiga', () => {
    const [a, b] = [5, 9].map((em) => so({ leituras: [{ cap: 'JHN.3', em }] }))
    expect(juntar(a, b).guardado).toEqual(a)
    expect(juntar(b, a).guardado).toEqual(a)
  })
  it('anotações diferentes viram uma, com a mais antiga primeiro', () => {
    expect(texto('daqui', 'do backup')).toBe('daqui\n\ndo backup')
    expect(texto('daqui', 'do backup', [2, 1])).toBe('do backup\n\ndaqui')
    expect(juntar(nota('a', 3), nota('b', 7)).guardado.notas[0].em).toBe(7)
  })
  it('não repete quando uma já contém a outra', () => {
    expect(texto('uma ideia', 'uma ideia')).toBe('uma ideia')
    expect(texto('uma ideia e outra', 'uma ideia')).toBe('uma ideia e outra')
    expect(texto('uma ideia', 'uma ideia e outra')).toBe('uma ideia e outra')
  })
  it('repetir o mesmo backup não muda nada', () => {
    const aqui = so({
      marcacoes: [{ ref: 'JHN.3.16', cor: 'rosa', em: 1 }, { ref: 'GEN.1.1', cor: 'azul', em: 2 }],
      notas: [{ ref: 'ROM.8.28', texto: 'outra', em: AGORA }],
      leituras: [{ cap: 'JHN.3', em: AGORA }],
    })
    const um = juntar(aqui, cheio).guardado
    expect(diferencas(aqui, um).length).toBeGreaterThan(0)
    expect(diferencas(um, juntar(um, cheio).guardado)).toEqual([])
  })
  it('dois aparelhos que trocam backups chegam ao mesmo lugar', () => {
    const [a, b] = [nota('primeira', 1), nota('segunda', 2)]
    const um = juntar(a, b).guardado
    const dois = juntar(b, a).guardado
    expect(um).toEqual(dois)
    expect(juntar(um, dois).guardado).toEqual(um)
  })
  it('se não couber, não corta: fica a do aparelho, e a outra é devolvida inteira', () => {
    const [a, b] = ['a', 'b'].map((x) => nota(x.repeat(NOTA_MAX - 100)))
    const r = juntar(a, b)
    expect(r.guardado).toEqual(a)
    expect(r.naoCouberam).toEqual(b.notas)
    const justo = juntar(nota('a'.repeat(NOTA_MAX - 3)), nota('b'))
    expect(justo.guardado.notas[0].texto).toHaveLength(NOTA_MAX)
    expect(justo.naoCouberam).toEqual([])
  })
})

describe('no aparelho', () => {
  beforeEach(async () => {
    vi.restoreAllMocks()
    vi.stubGlobal('localStorage', memoria())
    vi.stubGlobal('document', { documentElement: { dataset: {}, style: { setProperty() {} } }, querySelector: () => null })
    await Promise.all(banco.tables.map((t) => t.clear()))
    mudarAjustes(PADRAO)
  })
  const memoria = () => {
    const m = new Map<string, string>()
    return {
      get length() {
        return m.size
      },
      key: (i: number) => [...m.keys()][i],
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => m.set(k, v),
      removeItem: (k: string) => m.delete(k),
    }
  }
  const lido = (g = cheio) => ler(JSON.stringify(backup(g)))
  const temAqui = { ref: 'GEN.1.1', cor: 'azul', em: ontem } as const

  it('junta com o que já existe, e desfaz', async () => {
    await banco.marcacoes.add({ ...temAqui })
    const desfazer = await importar(lido(), 'juntar')
    expect((await lerGuardado()).marcacoes).toHaveLength(3)
    expect((await lerGuardado()).notas).toEqual(cheio.notas)
    await desfazer()
    expect(await lerGuardado()).toEqual(so({ marcacoes: [{ ...temAqui }] }))
  })
  it('desfazer não leva o que a pessoa fez depois', async () => {
    const desfazer = await importar(lido(), 'juntar')
    await banco.marcacoes.put({ ref: 'JHN.3.16', cor: 'rosa', em: AGORA })
    await banco.favoritos.add({ ref: 'GEN.1.1', em: AGORA })
    await desfazer()
    expect(await lerGuardado()).toEqual(so({ marcacoes: [{ ref: 'JHN.3.16', cor: 'rosa', em: AGORA }], favoritos: [{ ref: 'GEN.1.1', em: AGORA }] }))
  })
  it('substitui tudo, e desfaz', async () => {
    await banco.marcacoes.add({ ...temAqui })
    const desfazer = await importar(lido(), 'substituir')
    expect(diferencas(await lerGuardado(), cheio)).toEqual([])
    expect(lerAjustes().tema).toBe('escuro')
    await desfazer()
    expect(await lerGuardado()).toEqual(so({ marcacoes: [{ ...temAqui }] }))
    expect(lerAjustes()).toEqual(PADRAO)
  })
  it('se falhar no meio, nada muda', async () => {
    await banco.marcacoes.add({ ...temAqui })
    const quebra = () => {
      throw new Error('disco cheio')
    }
    banco.leituras.hook('creating', quebra)
    await expect(importar(lido(), 'substituir')).rejects.toThrow()
    await expect(importar(lido(), 'juntar')).rejects.toThrow()
    banco.leituras.hook('creating').unsubscribe(quebra)
    expect(await lerGuardado()).toEqual(so({ marcacoes: [{ ...temAqui }] }))
    expect(lerAjustes()).toEqual(PADRAO)
  })
  it('ajustes do backup só entram ao juntar se a pessoa não mudou os daqui', async () => {
    await importar(lido(), 'juntar')
    expect(lerAjustes().tema).toBe('escuro')
    mudarAjustes({ tema: 'claro', letra: 26 })
    await importar(lido(), 'juntar')
    expect(lerAjustes()).toMatchObject({ tema: 'claro', letra: 26 })
  })
  it('apaga tudo, e desfaz', async () => {
    await importar(lido(), 'substituir')
    // Uma anotação que não chegou a ser guardada também é da pessoa: sem isto, ela voltaria ao abrir o app de novo.
    const rascunho = 'graoagrao.rascunho.aba.JHN.3'
    localStorage.setItem(rascunho, 'x')
    const desfazer = await apagarTudo()
    expect(await lerGuardado()).toEqual(NADA)
    expect(lerAjustes()).toEqual(PADRAO)
    expect(localStorage.getItem(rascunho)).toBeNull()
    await desfazer()
    expect(localStorage.getItem(rascunho)).toBe('x')
    expect(diferencas(await lerGuardado(), cheio)).toEqual([])
    expect(lerAjustes().tema).toBe('escuro')
  })

  describe('entrega o arquivo', () => {
    const baixados: string[] = []
    const celular = (share: (d: ShareData) => Promise<void>, aceita = true) => {
      vi.stubGlobal('navigator', { canShare: () => aceita, share: vi.fn(share) })
      vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse') }))
    }
    beforeEach(() => {
      baixados.length = 0
      vi.stubGlobal('navigator', {})
      vi.stubGlobal('document', { createElement: () => ({ click() { baixados.push(this.download) }, download: '' }) })
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    })
    it('baixa onde não dá para compartilhar', async () => {
      expect(await guardarArquivo(cheio)).toBe('baixado')
      expect(baixados).toEqual([nomeDoArquivo()])
    })
    it('no celular, compartilha o arquivo certo', async () => {
      let foi: File | undefined
      celular(async (d) => void (foi = d.files?.[0]))
      expect(await guardarArquivo(cheio)).toBe('enviado')
      expect(foi?.name).toBe(nomeDoArquivo())
      expect(lerBackup(await foi!.text()).guardado).toEqual(cheio)
      expect(baixados).toEqual([])
    })
    it('se a pessoa cancelar, não baixa nada', async () => {
      celular(() => Promise.reject(new DOMException('', 'AbortError')))
      expect(await guardarArquivo(cheio)).toBe('cancelado')
      expect(baixados).toEqual([])
    })
    it('se o celular recusar o arquivo, baixa', async () => {
      celular(() => Promise.reject(new DOMException('', 'NotAllowedError')))
      expect(await guardarArquivo(cheio)).toBe('baixado')
      celular(async () => {}, false)
      expect(await guardarArquivo(cheio)).toBe('baixado')
    })
  })
})

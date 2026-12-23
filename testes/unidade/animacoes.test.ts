import { globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** Em um .module.css, o nome da animação ganha um prefixo do arquivo. Se ela não for de lá, o navegador não acha nada e a tela abre parada. */
const PALAVRAS = new Set(
  'none normal reverse alternate alternate-reverse forwards backwards both infinite running paused linear ease ease-in ease-out ease-in-out step-start step-end initial inherit unset'.split(' '),
)
const semComentario = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '')

describe('animações', () => {
  const base = semComentario(readFileSync('src/estilos/base.css', 'utf8'))
  const gerais = [...base.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1])

  it('cada animação geral tem a variável com o mesmo nome', () => {
    expect(gerais).toEqual(expect.arrayContaining(['sobe', 'tece', 'surge']))
    for (const g of gerais) expect(base).toContain(`--${g}: ${g};`)
  })

  it('os módulos só chamam animação que existe', () => {
    const erros: string[] = []
    for (const f of globSync('src/**/*.module.css')) {
      const t = semComentario(readFileSync(f, 'utf8'))
      const daqui = new Set([...t.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]))
      for (const [, valor] of t.matchAll(/(?<![-\w])animation(?:-name)?\s*:\s*([^;}]+)/g)) {
        for (const [, v] of valor.matchAll(/var\(--(sobe|tece|surge)\)/g)) if (!gerais.includes(v)) erros.push(`${f}: --${v}`)
        let s = valor
        while (/\([^()]*\)/.test(s)) s = s.replace(/[\w-]*\([^()]*\)/g, ' ')
        for (const [nome] of s.matchAll(/(?<![\d.\w-])[a-z][\w-]*/gi)) if (!PALAVRAS.has(nome) && !daqui.has(nome)) erros.push(`${f}: ${nome}`)
      }
    }
    expect(erros).toEqual([])
  })
})

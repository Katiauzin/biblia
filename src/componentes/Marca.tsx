/** A logo: um livro encapado no pano do app. Desenhada por scripts/logo.mjs, com o fio no ponto certo para cada tamanho. */
export function Marca({ tamanho = 48 }: { tamanho?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- já vem nos tamanhos certos, e o app não tem servidor de imagens
    <img
      src="/icones/livro-180.png"
      srcSet="/icones/livro-60.png 60w, /icones/livro-120.png 120w, /icones/livro-180.png 180w"
      sizes={`${tamanho}px`}
      width={tamanho}
      height={tamanho}
      alt=""
      style={{ display: 'block', borderRadius: tamanho * 0.225 }}
    />
  )
}

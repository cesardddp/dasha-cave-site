<template>
  <div class="site-atmosphere" aria-hidden="true" />
</template>

<style scoped>
/*
 * Cenário fixo atrás do conteúdo: o verde do topo escurece e uma neblina
 * preta sobe do rodapé, densa embaixo e rarefeita em cima.
 *
 * A neblina é uma imagem estática (`public/imagens/neblina*.webp`) gerada a
 * partir da versão em CSS puro que existia aqui antes. Ela era composta por
 * 18 gradientes radiais mais uma máscara de ruído SVG: funcionava, mas cada
 * camada de tela cheia custava repintura a cada scroll, o que travava no
 * celular. Assar o resultado num WebP deixou o navegador só com um
 * `background-image` para compor.
 *
 * Para regerar as imagens depois de mudar a paleta, veja
 * docs/neblina-fundo-css.md.
 */
.site-atmosphere {
  position: fixed;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
  /* a cor sólida aparece antes da imagem carregar e evita flash branco */
  background-color: var(--color-page-fog);
  /* promove a camada uma única vez: o scroll não repinta o fundo */
  transform: translateZ(0);
  contain: strict;
  /* impede o navegador de reavaliar o fundo em cada frame no mobile */
  will-change: auto;
}

.site-atmosphere::before {
  content: '';
  position: absolute;
  inset: 0;
  /* cada variante já foi assada na proporção certa, então `100% 100%`
     não deforma nada. Sem isso a neblina esticava em telas wides. */
  background-image: url('/imagens/neblina.webp'); /* 16:10 — padrão */
  background-size: 100% 100%;
  background-position: center;
  background-repeat: no-repeat;
}

/* A neblina é feita de gradientes proporcionais: assada numa proporção e
   esticada noutra ela perde a forma das nuvens. Por isso uma variante por
   faixa de proporção, em ordem da mais estreita para a mais larga. O
   navegador só baixa a imagem da faixa que casar.

   As divisórias ficam na média geométrica entre as proporções vizinhas
   (ex.: entre 9:16 = 0,56 e 4:3 = 1,33 a divisória é 0,87), que é o ponto
   de menor distorção possível para os dois lados. */

/* até 13:15 (0,87) — celular em pé */
@media (max-aspect-ratio: 13 / 15) {
  .site-atmosphere::before {
    background-image: url('/imagens/neblina-retrato.webp'); /* 900x1600 — 9:16 */
  }
}

/* 13:15 a 3:2 (1,5) — tablet, janela quase quadrada */
@media (min-aspect-ratio: 13 / 15) and (max-aspect-ratio: 3 / 2) {
  .site-atmosphere::before {
    background-image: url('/imagens/neblina-medio.webp'); /* 1280x960 — 4:3 */
  }
}

/* 3:2 a 17:10 (1,7) — aqui o padrão 16:10 já está quase exato */

/* 17:10 a 2:1 — monitor HD 16:9 */
@media (min-aspect-ratio: 17 / 10) and (max-aspect-ratio: 2 / 1) {
  .site-atmosphere::before {
    background-image: url('/imagens/neblina-wide.webp'); /* 1920x1080 — 16:9 */
  }
}

/* acima de 2:1 — monitor ultrawide 21:9 */
@media (min-aspect-ratio: 2 / 1) {
  .site-atmosphere::before {
    background-image: url('/imagens/neblina-ultrawide.webp'); /* 2560x1080 — 21:9 */
  }
}
</style>

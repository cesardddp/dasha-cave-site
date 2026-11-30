<template>
  <div class="site-atmosphere" aria-hidden="true">
    <div class="site-atmosphere__base" />
    <div class="site-atmosphere__fog site-atmosphere__fog--veil" />
    <div class="site-atmosphere__fog site-atmosphere__fog--haze" />
    <div class="site-atmosphere__fog site-atmosphere__fog--smoke" />
    <div class="site-atmosphere__fog site-atmosphere__fog--wisps" />
    <div class="site-atmosphere__grain" />
  </div>
</template>

<style scoped>
/*
 * Cenário fixo atrás do conteúdo: o verde do topo escurece e uma neblina
 * preta sobe do rodapé, densa embaixo e rarefeita em cima.
 * Feito só com CSS + SVG inline (feTurbulence), sem imagens externas.
 */
.site-atmosphere {
  --fog-noise: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='800'%3E%3Cfilter id='f' x='0' y='0' width='100%25' height='100%25'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.008 0.02' numOctaves='5' seed='9' stitchTiles='stitch'/%3E%3CfeColorMatrix type='luminanceToAlpha'/%3E%3CfeComponentTransfer%3E%3CfeFuncA type='linear' slope='2.4' intercept='-0.6'/%3E%3C/feComponentTransfer%3E%3C/filter%3E%3Crect width='800' height='800' filter='url(%23f)'/%3E%3C/svg%3E");
  --fog-noise-fine: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400'%3E%3Cfilter id='f' x='0' y='0' width='100%25' height='100%25'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.02 0.045' numOctaves='4' seed='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='luminanceToAlpha'/%3E%3CfeComponentTransfer%3E%3CfeFuncA type='linear' slope='1.8' intercept='-0.5'/%3E%3C/feComponentTransfer%3E%3C/filter%3E%3Crect width='400' height='400' filter='url(%23f)'/%3E%3C/svg%3E");

  position: fixed;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
  background: #05080a;
}

.site-atmosphere__base {
  position: absolute;
  inset: 0;
  background: var(--color-page-background);
}

.site-atmosphere__fog {
  position: absolute;
  inset: -20%;
  mask-image: var(--fog-noise);
  mask-repeat: repeat;
  mask-size: 800px 800px;
}

/* Véu geral: tira o verde chapado do topo sem apagar a cor. */
.site-atmosphere__fog--veil {
  background: linear-gradient(
    180deg,
    rgb(2 4 6 / 22%) 0%,
    rgb(2 4 6 / 30%) 18%,
    rgb(2 4 6 / 44%) 38%,
    rgb(2 4 6 / 58%) 58%,
    rgb(2 4 6 / 74%) 78%,
    rgb(2 4 6 / 90%) 100%
  );
  filter: blur(24px);
}

/* Massa contínua: preenche o rodapé e se dissolve antes do meio da tela. */
.site-atmosphere__fog--haze {
  background:
    radial-gradient(120% 62% at 50% 118%, #010203 0%, rgb(2 4 5 / 96%) 34%, rgb(4 7 9 / 62%) 66%, transparent 100%),
    radial-gradient(70% 42% at 10% 104%, #010203 0%, rgb(2 4 5 / 70%) 46%, transparent 100%),
    radial-gradient(70% 44% at 92% 108%, #010203 0%, rgb(2 4 5 / 70%) 46%, transparent 100%);
  filter: blur(36px);
  /* Animação desativada por enquanto (custo de performance). Para reativar, descomente a linha e os @keyframes abaixo. */
  /* animation: fog-breathe 34s ease-in-out infinite alternate; */
}

/* Colunas de fumaça: sobem mais alto que a massa, com bordas orgânicas. */
.site-atmosphere__fog--smoke {
  background:
    radial-gradient(20% 34% at 22% 88%, rgb(2 4 6 / 88%) 0%, rgb(2 4 6 / 44%) 50%, transparent 100%),
    radial-gradient(16% 30% at 44% 78%, rgb(2 4 6 / 76%) 0%, rgb(2 4 6 / 34%) 52%, transparent 100%),
    radial-gradient(22% 36% at 66% 92%, rgb(2 4 6 / 86%) 0%, rgb(2 4 6 / 40%) 50%, transparent 100%),
    radial-gradient(15% 28% at 86% 74%, rgb(2 4 6 / 72%) 0%, rgb(2 4 6 / 32%) 52%, transparent 100%);
  filter: blur(20px);
  /* animation: fog-rise 46s ease-in-out infinite alternate; */
}

/* Volutas finas: continuam subindo até o topo, cada vez mais rarefeitas. */
.site-atmosphere__fog--wisps {
  background:
    radial-gradient(26% 16% at 18% 6%, rgb(3 6 8 / 26%) 0%, transparent 100%),
    radial-gradient(22% 14% at 62% 2%, rgb(3 6 8 / 22%) 0%, transparent 100%),
    radial-gradient(24% 18% at 88% 12%, rgb(3 6 8 / 24%) 0%, transparent 100%),
    radial-gradient(22% 18% at 34% 22%, rgb(3 6 8 / 30%) 0%, transparent 100%),
    radial-gradient(20% 16% at 74% 28%, rgb(3 6 8 / 28%) 0%, transparent 100%),
    radial-gradient(18% 20% at 10% 38%, rgb(3 6 8 / 36%) 0%, transparent 100%),
    radial-gradient(20% 22% at 46% 44%, rgb(3 6 8 / 34%) 0%, transparent 100%),
    radial-gradient(18% 22% at 84% 50%, rgb(3 6 8 / 34%) 0%, transparent 100%),
    radial-gradient(20% 24% at 24% 62%, rgb(3 6 8 / 44%) 0%, transparent 100%),
    radial-gradient(22% 26% at 66% 68%, rgb(3 6 8 / 42%) 0%, transparent 100%);
  filter: blur(28px);
  /* animation: fog-drift 62s ease-in-out infinite alternate; */
}

/* Grão fino: evita que a neblina pareça um degradê chapado. */
.site-atmosphere__grain {
  position: absolute;
  inset: 0;
  opacity: 0.45;
  background-image: var(--fog-noise-fine);
  background-repeat: repeat;
  background-size: 400px 400px;
  mask-image: linear-gradient(to top, #000 0%, rgb(0 0 0 / 72%) 38%, rgb(0 0 0 / 42%) 68%, transparent 100%);
  mix-blend-mode: multiply;
}

/*
 * Animações do nevoeiro: prontas para uso, mas desligadas por padrão para
 * não pesar na performance. Para ligar, descomente os blocos abaixo e os
 * `animation:` correspondentes em cada camada de neblina.
 *
@keyframes fog-breathe {
  from {
    transform: translate3d(-1.5%, 1.5%, 0) scale(1.02);
    opacity: 0.92;
  }

  to {
    transform: translate3d(1.5%, -1%, 0) scale(1.06);
    opacity: 1;
  }
}

@keyframes fog-rise {
  from {
    transform: translate3d(0, 6%, 0) scale(1.04);
    opacity: 0.6;
  }

  to {
    transform: translate3d(-1.5%, -8%, 0) scale(1.1);
    opacity: 1;
  }
}

@keyframes fog-drift {
  from {
    transform: translate3d(2.5%, 2%, 0) scale(1.03);
    opacity: 0.55;
  }

  to {
    transform: translate3d(-2.5%, -5%, 0) scale(1.09);
    opacity: 0.95;
  }
}

@media (prefers-reduced-motion: reduce) {
  .site-atmosphere__fog {
    animation: none;
  }
}
*/
</style>

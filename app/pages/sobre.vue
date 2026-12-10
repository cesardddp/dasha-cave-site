<script setup lang="ts">
const pageUrl = absoluteUrl('/sobre')
const description = 'Capricorniane, parte da comunidade LGBTQIAPN+ e neurodivergente. Com formação em Filosofia e Nutrição, dedico-me à escrita de amores fora do convencional, explorando temas intensos, atmosferas sombrias, suspense e paixão.'

useSeoMeta({
  title: 'Sobre | Dasha Cave',
  description,
  ogTitle: 'Sobre | Dasha Cave',
  ogDescription: description,
  ogUrl: pageUrl,
  ogType: 'website',
  twitterCard: 'summary_large_image',
})

useHead({
  link: [{ rel: 'canonical', href: pageUrl }],
})
</script>

<template>
  <main class="sobre-page">
    <SiteIdentityHeader :show-subtitle="false" :show-profile-links="false" />

    <section class="sobre-bio" aria-label="Sobre Dasha Cave">
      <h2><strong class="sobre-bio__highlight">
          Escritore de mundos sombrios e romances
          <br>
          Entre o horror, o queer e o belo 🗝️🏳️‍⚧️🏳️‍🌈
        </strong>
      </h2>
      <p>

        {{ description }}
      </p>

      <HomeProfileLinks class="home-profile-links" v-if="true" flush :show-portrait="false" blog-to="/blog" />
      <BlogBookCarousel />

    </section>
  </main>
</template>

<style scoped>
.home-profile-links {
  margin-top: 1rem;
  margin-bottom: 1rem;
}

.sobre-page {
  box-sizing: border-box;
  width: min(100%, 680px);
  margin: 0 auto;
  padding: 2.5rem 1rem 4rem;
  color: #fff;
}

.sobre-bio {
  width: 100%;
  margin: 1.5rem auto 0;
  font-family: "Courier Prime", monospace;
  text-align: left;
}

.sobre-bio p {
  margin: 0;
  color: rgb(255 255 255 / 92%);
  font-size: 0.975rem;
  line-height: 1.65;
  text-wrap: pretty;
}

.sobre-bio__highlight {
  color: #00ffaa;
  font-weight: 700;
}
</style>

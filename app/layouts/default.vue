<template>
  <div class="site-layout">
    <SiteAtmosphere />
    <SiteTopBar />
    <slot />
  </div>
</template>

<style scoped>
.site-layout {
  position: relative;
  min-height: 100vh;
  background: transparent;
  color: #fff;
}
</style>

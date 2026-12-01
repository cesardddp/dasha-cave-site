import { readonly, shallowRef } from 'vue'

interface SwipeStart {
  pointerId: number
  x: number
  y: number
  // Elemento que recebeu a captura no pointerdown. Guardar a referência evita
  // liberar a captura em outro elemento quando o pointerup vem de outro alvo.
  captureTarget: HTMLElement | null
}

const SWIPE_THRESHOLD = 48

interface CarouselOptions {
  // Slide inicial: lido uma única vez, na criação. Pode vir de um getter para
  // depender de dados que só existem depois do setup.
  initialSlide?: number | (() => number)
}

export function useCarousel(
  slideCount: number | (() => number),
  options: CarouselOptions = {},
) {
  // A contagem pode ser reativa: o carrossel valida a cada uso em vez de
  // congelar o número de slides do momento da criação.
  function readSlideCount() {
    const count = typeof slideCount === 'function' ? slideCount() : slideCount
    if (!Number.isInteger(count) || count < 1) {
      throw new RangeError('Carousel must contain at least one slide.')
    }

    return count
  }

  const count = readSlideCount()

  function readInitialSlide() {
    const requested = options.initialSlide
    if (requested === undefined) return 0

    const index = typeof requested === 'function' ? requested() : requested
    return Number.isInteger(index) && index >= 0 && index < count ? index : 0
  }

  const activeSlide = shallowRef(readInitialSlide())
  const swipeStart = shallowRef<SwipeStart | null>(null)

  function showPreviousSlide() {
    const count = readSlideCount()
    activeSlide.value = (activeSlide.value - 1 + count) % count
  }

  function showNextSlide() {
    activeSlide.value = (activeSlide.value + 1) % readSlideCount()
  }

  function selectSlide(index: number) {
    const count = readSlideCount()
    if (!Number.isInteger(index) || index < 0 || index >= count) {
      throw new RangeError('Selected slide is outside the carousel.')
    }

    activeSlide.value = index
  }

  // Em toque, o navegador libera a captura sozinho antes do pointerup, mas
  // hasPointerCapture ainda responde true e releasePointerCapture lança
  // NotFoundError ("Invalid pointer id"). Por isso o try/catch.
  function releaseSwipeCapture(start: SwipeStart) {
    const target = start.captureTarget
    if (!target) return

    try {
      if (target.hasPointerCapture(start.pointerId)) {
        target.releasePointerCapture(start.pointerId)
      }
    } catch {
      // Captura já liberada pelo navegador: nada a fazer.
    }
  }

  function reset() {
    activeSlide.value = 0
    if (swipeStart.value) releaseSwipeCapture(swipeStart.value)
    swipeStart.value = null
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      showPreviousSlide()
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      showNextSlide()
    }
  }

  function startSwipe(event: PointerEvent) {
    if (!event.isPrimary || event.pointerType === 'mouse') {
      return
    }

    const target = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
    const start: SwipeStart = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      captureTarget: null,
    }

    if (target) {
      try {
        target.setPointerCapture(event.pointerId)
        start.captureTarget = target
      } catch {
        // Sem captura o swipe ainda funciona: pointerup chega por bubbling.
      }
    }

    swipeStart.value = start
  }

  function finishSwipe(event: PointerEvent) {
    const start = swipeStart.value
    if (!start || event.pointerId !== start.pointerId) {
      return
    }

    swipeStart.value = null
    releaseSwipeCapture(start)

    const deltaX = event.clientX - start.x
    const deltaY = event.clientY - start.y
    if (Math.abs(deltaX) < SWIPE_THRESHOLD || Math.abs(deltaX) <= Math.abs(deltaY)) {
      return
    }

    if (deltaX < 0) {
      showNextSlide()
    } else {
      showPreviousSlide()
    }
  }

  function cancelSwipe() {
    if (swipeStart.value) releaseSwipeCapture(swipeStart.value)
    swipeStart.value = null
  }

  return {
    activeSlide: readonly(activeSlide),
    cancelSwipe,
    finishSwipe,
    handleKeydown,
    reset,
    selectSlide,
    showNextSlide,
    showPreviousSlide,
    startSwipe,
  }
}

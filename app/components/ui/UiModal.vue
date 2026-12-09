<script setup lang="ts">
// Modal built on the native <dialog> element. The browser provides the focus
// trap, makes the rest of the page inert and closes the dialog on Escape.
// Usage: <UiModal v-model="open" title="Delete audit">...</UiModal>
defineProps<{
  title: string
}>()

const open = defineModel<boolean>({ default: false })

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const titleId = useId()

let opener: HTMLElement | null = null
let pressedOnBackdrop = false

function sync(value: boolean) {
  const element = dialog.value
  if (!element) return

  if (value && !element.open) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    element.showModal()
  }
  else if (!value && element.open) {
    element.close()
  }
}

watch(open, sync, { flush: 'post' })
onMounted(() => sync(open.value))

// Runs for every way of closing: Escape, the close button and the model.
function onClose() {
  open.value = false
  opener?.focus()
  opener = null
}

// Only a click that starts and ends on the backdrop closes the dialog, so
// selecting text inside it and releasing the mouse outside does not.
// The dialog has no padding, so a click on the dialog itself is a backdrop click.
function onPointerDown(event: PointerEvent) {
  pressedOnBackdrop = event.target === dialog.value
}

function onClick(event: MouseEvent) {
  if (pressedOnBackdrop && event.target === dialog.value) open.value = false
  pressedOnBackdrop = false
}
</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    class="m-auto w-full max-w-md rounded-lg bg-white p-0 text-slate-900 shadow-xl backdrop:bg-navy-950/60"
    @close="onClose"
    @pointerdown="onPointerDown"
    @click="onClick"
  >
    <div class="p-6">
      <div class="flex items-start justify-between gap-4">
        <h2 :id="titleId" class="text-lg font-semibold text-navy-900">{{ title }}</h2>
        <button
          type="button"
          aria-label="Close"
          class="-m-1 rounded-md p-1 text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus:outline-2 focus:outline-offset-2 focus:outline-green-600 motion-reduce:transition-none"
          @click="open = false"
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
      </div>

      <div v-if="open" class="mt-3 text-sm text-slate-700">
        <slot />
      </div>

      <div v-if="open && $slots.footer" class="mt-6 flex justify-end gap-3">
        <slot name="footer" />
      </div>
    </div>
  </dialog>
</template>

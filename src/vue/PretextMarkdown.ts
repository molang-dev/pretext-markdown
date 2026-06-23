import { defineComponent, h, ref, onMounted, onUnmounted, watch, type PropType } from 'vue'
import { PretextCore } from '../core/PretextCore'
import type { PretextCoreHandle } from '../core/types'
import type { PretextBinding } from '../core/binding'

export type { PretextCoreHandle as PretextMarkdownHandle }

export const PretextMarkdown = defineComponent({
  name: 'PretextMarkdown',
  props: {
    value: { type: String, required: true },
    fontSize: { type: Number, default: 14 },
    fontFamily: { type: String, default: 'Menlo, Monaco, "Courier New", monospace' },
    className: { type: String, default: '' },
    style: { type: String, default: '' },
    binding: { type: Object as PropType<PretextBinding | null>, default: null },
    active: { type: Boolean, default: false },
  },
  emits: {},
  setup(props, { expose }) {
    const hostRef = ref<HTMLElement>()
    let core: PretextCore | null = null

    onMounted(() => {
      if (!hostRef.value) return
      core = new PretextCore(hostRef.value, {
        value: props.value,
        fontSize: props.fontSize,
        fontFamily: props.fontFamily,
        className: props.className,
        style: props.style,
        binding: props.binding ?? undefined,
        active: props.active,
      })
    })

    onUnmounted(() => {
      core?.destroy()
      core = null
    })

    watch(
      () => [props.value, props.fontSize, props.fontFamily, props.className, props.style, props.binding, props.active] as const,
      ([value, fontSize, fontFamily, className, style, binding, active]) => {
        core?.updateOptions({
          value,
          fontSize,
          fontFamily,
          className,
          style,
          binding: binding ?? undefined,
          active,
        })
      },
    )

    expose({
      getVisibleBlocks: () => core?.handle.getVisibleBlocks() ?? { from: 0, to: 0 },
      showBlocks: (from: number) => core?.handle.showBlocks(from),
      updateBlock: (idx: number, block: Parameters<PretextCoreHandle['updateBlock']>[1]) => core?.handle.updateBlock(idx, block),
    } as PretextCoreHandle)

    return () => h('div', { ref: hostRef, style: { height: '100%', width: '100%' } })
  },
})

import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: { ...minimal2023Preset, maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#2F4A3A' } }, apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#2F4A3A' } } },
  images: ['public/icon.svg'],
})

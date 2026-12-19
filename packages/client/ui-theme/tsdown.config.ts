import { fileURLToPath } from 'node:url'
import { clientBundle, readStylesheet } from '../tsdown.client.ts'

export default clientBundle(import.meta.dirname, ['lib/types/index.js'], {
  lib: {
    plugins: [{
      name: 'dsh-application-stylesheet',
      async buildStart() {
        const source = fileURLToPath(new URL('./src/styles/tailwind.css', import.meta.url))
        this.emitFile({
          type: 'asset', fileName: 'styles/tailwind.css',
          source: await readStylesheet(this, source), originalFileName: source,
        })
      },
    }],
  },
})

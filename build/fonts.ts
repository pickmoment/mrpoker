import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { Plugin } from 'vite'

// Keep the official, unmodified font slices whose unicode-range covers UI text.
export function tableFonts(): Plugin {
  return {
    name: 'table-fonts',
    enforce: 'pre',
    apply: 'build',
    async load(id) {
      if (!id.endsWith('/pretendardvariable-dynamic-subset.css')) return
      const files = (await readdir('src', { recursive: true })).filter((f) => /\.(tsx?|css)$/.test(f))
      const source = await Promise.all(files.map((f) => readFile(join('src', f), 'utf8')))
      const codes = Array.from(new Set(source.join('') + '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'), (c) =>
        c.codePointAt(0)!,
      )
      const css = await readFile(id, 'utf8')
      const faces = css.match(/@font-face\s*\{[^}]*\}/g)
      if (!faces) throw new Error('Missing Pretendard slices')
      return faces
        .filter((face) =>
          Array.from(face.matchAll(/U\+([a-f\d]+)(?:-([a-f\d]+))?/gi)).some(
            ([, first, last = first]) => {
              const start = parseInt(first, 16),
                end = parseInt(last, 16)
              return codes.some((c) => c >= start && c <= end)
            },
          ),
        )
        .join('\n')
    },
    async generateBundle() {
      const files = [
        'pretendard/dist/LICENSE.txt',
        '@fontsource-variable/nunito/LICENSE',
        'react/LICENSE',
        'react-dom/LICENSE',
        'qrcode.react/LICENSE',
        'lucide-react/LICENSE',
      ]
      const texts = await Promise.all(
        files.map(async (f) => f + '\n' + (await readFile(join('node_modules', f), 'utf8'))),
      )
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: texts.join('\n\n') })
    },
  }
}

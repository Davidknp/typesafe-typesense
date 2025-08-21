import { defineConfig } from 'tsup'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
  },
  format: ['esm'],
  target: 'es2022',
  platform: 'node',
  dts: {
    resolve: true,
  },
  sourcemap: true,
  clean: true,
  splitting: false,
  // Enable path resolution for TypeScript aliases
  esbuildOptions(options) {
    options.resolveExtensions = ['.ts', '.js']
    options.alias = {
      '@': './src',
    }
  },
})

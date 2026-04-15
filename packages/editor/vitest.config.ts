import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    server: {
      deps: {
        // three-mesh-bvh ships a UMD build that evaluates poorly in Vitest's
        // node environment; stub it since the plan-export unit tests do not
        // touch BVH-backed code paths.
        inline: ['three-mesh-bvh'],
      },
    },
  },
  resolve: {
    alias: {
      'three-mesh-bvh': new URL('./src/test/stubs/three-mesh-bvh.ts', import.meta.url).pathname,
      'three-bvh-csg': new URL('./src/test/stubs/empty.ts', import.meta.url).pathname,
    },
  },
})

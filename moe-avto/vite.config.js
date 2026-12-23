// One script: the page must also work as a single file.
export default {build:{assetsInlineLimit:f=>f.endsWith('.webp'),rollupOptions:{output:{inlineDynamicImports:true}},chunkSizeWarningLimit:2000}}

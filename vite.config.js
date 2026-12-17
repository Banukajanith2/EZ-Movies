import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(),  tailwindcss(),],
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        // Vendor code changes rarely: separate chunks stay cached across deploys (P4)
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          // Firestore is loaded on demand (src/firebase/firestore.js); keep it out of the eager chunk (P4)
          if (/[\\/]@?firebase[\\/](firestore|webchannel-wrapper)[\\/]/.test(id)) return "firestore";
          if (id.includes("firebase")) return "firebase";
          if (id.includes("swiper")) return "swiper";
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return "react";
        },
      },
    },
  },
  base: '/EZ-Movies/',
})

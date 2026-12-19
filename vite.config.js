import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: process.env.BASE_URL || '/',
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 30
            },
            {
              name: 'vendor-firebase-app',
              test: /[\\/]node_modules[\\/](firebase[\\/]app|@firebase[\\/](app|util|component|logger|installations))[\\/]/,
              priority: 28
            },
            {
              name: 'vendor-firebase-auth',
              test: /[\\/]node_modules[\\/](firebase[\\/]auth|@firebase[\\/]auth)[\\/]/,
              priority: 26
            },
            {
              name: 'vendor-firebase-firestore',
              test: /[\\/]node_modules[\\/](firebase[\\/]firestore|@firebase[\\/](firestore|webchannel-wrapper)|@grpc)[\\/]/,
              priority: 25
            },
            {
              name: 'vendor-firebase-extras',
              test: /[\\/]node_modules[\\/](firebase[\\/](storage|database)|@firebase[\\/](storage|database))[\\/]/,
              priority: 24
            },
            {
              name: 'vendor-lucide',
              test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
              priority: 15
            }
          ]
        }
      }
    }
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true
      }
    }
  }
})

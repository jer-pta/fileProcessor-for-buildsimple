import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],

  // Development server configuration
  server: {
    port: 3000,
    host: true, // Allow external connections
    open: true, // Auto-open browser
    cors: true,

    // Proxy API calls to backend during development
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
        secure: false,
        ws: true, // Enable websockets if needed
      },
    },
  },

  // Preview server (for production build testing)
  preview: {
    port: 4173,
    host: true,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
        secure: false,
      },
    },
  },

  // Build configuration
  build: {
    outDir: process.env.OUT_DIR ?? "../backend/dist/app",
    sourcemap: true,
    target: "esnext",
    minify: "esbuild",

    // Chunk splitting for better caching
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ["react", "react-dom"],
          icons: ["lucide-react"],
        },
      },
    },

    // Optimize bundle size
    chunkSizeWarningLimit: 1000,
  },

  // Path resolution
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@components": path.resolve(__dirname, "./src/components"),
      "@utils": path.resolve(__dirname, "./src/utils"),
      "@types": path.resolve(__dirname, "./src/types"),
    },
  },

  // Environment variables
  define: {
    __DEV__: JSON.stringify(process.env.NODE_ENV === "development"),
    __API_URL__: JSON.stringify(
      process.env.VITE_API_URL || "http://localhost:3001/api"
    ),
  },

  // Optimizations
  optimizeDeps: {
    include: ["react", "react-dom", "lucide-react"],
    exclude: ["@vite/client", "@vite/env"],
  },

  // CSS configuration
  css: {
    postcss: "./postcss.config.js",
    devSourcemap: true,
  },

  // TypeScript configuration
  esbuild: {
    target: "esnext",
    logOverride: {
      "this-is-undefined-in-esm": "silent",
    },
  },

  // Enable/disable features
  clearScreen: false, // Keep console history
});

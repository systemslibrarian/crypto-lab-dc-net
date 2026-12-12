import { defineConfig } from "vite";
import pyodideAssets from "crypto-lab-hidden-bit/vite-pyodide";
import pythonKit from "crypto-lab-hidden-bit/vite-python-kit";

export default defineConfig({
  base: "/crypto-lab-dc-net/",
  plugins: [
    pyodideAssets(),
    pythonKit({
      fileName: "dc-net-python-kit.zip",
      prefix: "dc-net-python-kit",
    }),
  ],
  build: {
    sourcemap: true,
    rollupOptions: { input: { index: "index.html" } },
  },
});

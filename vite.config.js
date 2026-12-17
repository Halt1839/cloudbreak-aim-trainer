import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The build is one self-contained HTML file that also opens by double-clicking it.
export default defineConfig({ plugins: [viteSingleFile()], build: { chunkSizeWarningLimit: 2000 } });

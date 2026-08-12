import { defineConfig } from "vite";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const motionCanvas = require("@motion-canvas/vite-plugin").default;
const ffmpeg = require("@motion-canvas/ffmpeg").default;

export default defineConfig({
  plugins: [
    motionCanvas({
      project: ["./src/project.ts", "./src/project-render.ts"],
    }),
    ffmpeg(),
  ],
});

// Single-scene project used by the pipeline's per-scene rendering pass.
// The scene module (`render-scene.tsx`) is rewritten by the orchestrator
// before each render to point to the desired primitive + data.
import { makeProject } from "@motion-canvas/core";
import "./fonts.css";
import activeScene from "./render-scene?scene";

export default makeProject({
  scenes: [activeScene],
  variables: {},
  experimentalFeatures: false,
});

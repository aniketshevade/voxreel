import { makeProject } from "@motion-canvas/core";
import "./fonts.css";
import sampleDiagram from "./scenes/sample-concept-diagram?scene";
import sampleBar from "./scenes/sample-data-bar?scene";
import sampleQuote from "./scenes/sample-quote-reveal?scene";
import libGallery from "./scenes/lib-gallery?scene";

export default makeProject({
  scenes: [libGallery, sampleDiagram, sampleBar, sampleQuote],
  variables: {},
  experimentalFeatures: false,
});

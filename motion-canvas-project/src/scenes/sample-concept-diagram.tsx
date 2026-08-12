import { conceptDiagramScene } from "../primitives/concept-diagram";

// Sample data: supply-and-demand feedback loop
export default conceptDiagramScene({
  title: "Supply & Demand",
  accent: "amber",
  nodes: [
    { id: "price",   label: "Price",  x:    0, y: -300 },
    { id: "supply",  label: "Supply", x: -350, y:  150 },
    { id: "demand",  label: "Demand", x:  350, y:  150 },
  ],
  edges: [
    { from: "price",  to: "supply",  label: "↑ price → ↑ supply" },
    { from: "price",  to: "demand",  label: "↑ price → ↓ demand" },
    { from: "supply", to: "demand",  label: "equilibrium" },
  ],
});

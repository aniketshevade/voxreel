import { dataBarScene } from "../primitives/data-bar";

// Sample: Stockholm rent-control wait times by area
export default dataBarScene({
  title: "Stockholm rent-controlled apartment waitlist",
  accent: "amber",
  unit: " yrs",
  bars: [
    { label: "Suburbs",          value: 5,  color: "blue-grey" },
    { label: "Greater Stockholm", value: 9,  color: "amber" },
    { label: "Central",          value: 20, color: "coral" },
  ],
  source: "Source: Boverket housing report",
});

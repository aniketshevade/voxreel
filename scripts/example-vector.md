---
title: "Goodhart's Law"
slug: example-vector
mood: reflective
eyebrow: "Thinking tools · No. 02"
brand_mark: ""
scenes:
  - visual: quote-reveal
    data:
      quote: "When a measure becomes a target, it ceases to be a good measure."
      attribution: "Charles Goodhart"
      accent: "amber"
  - visual: causal-chain
    data:
      title: "How it breaks"
      accent: "coral"
      steps:
        - "Pick a metric"
        - "Reward the metric"
        - "People optimise the metric"
        - "The metric stops tracking the goal"
  - visual: comparison
    data:
      title: "Measure versus intent"
      accent: "teal"
      branches:
        - { input: "Lines of code",   output: "verbose software",    color: "coral" }
        - { input: "Working software", output: "hard to count",      color: "amber" }
  - visual: data-reveal
    data:
      number: "100%"
      label: "of targets can be hit without achieving the goal"
      accent: "coral"
  - visual: principle-card
    data:
      eyebrow: "The takeaway"
      principle: "Measure many things. Reward judgement."
      subtext: "A single rewarded number is a single point of failure."
      accent: "amber"
---

# Scene 1 · Hook

In nineteen seventy-five, an economist noticed something about the statistics his central bank relied on. The moment they started steering by a number, that number stopped telling the truth.

# Scene 2 · The mechanism

The chain is always the same. You pick a metric because it correlates with something you care about. You attach rewards to it. People optimise for the reward, not for the thing you actually wanted. And the correlation quietly breaks.

# Scene 3 · What it looks like

Pay engineers for lines of code and you get verbose software. The goal was working software, but working software is hard to count, and the thing that is easy to count is the thing that gets counted.

# Scene 4 · The uncomfortable part

Every target can be hit without achieving the goal it stood for. The gap is not a sign of dishonest people. It is a structural feature of measuring anything at all.

# Scene 5 · The takeaway

So measure many things and reward judgement. A single rewarded number is a single point of failure, and the people closest to it will always find the shortest path to it.

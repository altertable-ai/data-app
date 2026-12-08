# Performance

Apps render whatever data authors query. Optimize for heavy results on slow devices.

1. Build the workload: a fixture or gallery page with realistic heavy data, such as many charts over a long range. Record how you load it.
2. Measure before changing anything, with the same workload each time: input delay or frame time with CPU throttling, rendered element counts, render counts, or bundle size. Keep the numbers.
3. Profile and name the costs, largest first. Common SDK costs are work per sample, urgent renders above every widget, and objects such as `Intl` formatters rebuilt per call.
4. Fix one cost at a time. Keep author APIs unchanged unless the cost comes from the API itself.
5. Keep behavior: run the public API workflows for every component you touched, and check loading, refresh, hover, and keyboard behavior in the gallery.
6. Measure again with the same workload, and report before and after for each number ([`prove-it-works`](../principles/prove-it-works.md)).
7. Verify through [`project-standards`](../../project-standards/SKILL.md), and name what still costs the most.

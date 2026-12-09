# Performance

Apps render whatever data authors query. Optimize for heavy results on slow devices.

1. Build the workload: a fixture or gallery page with realistic heavy data, such as many charts over a long range. Record how you load it.
2. Measure before changing anything, with the same workload each time: input delay or frame time with CPU throttling, rendered element counts, render counts, or bundle size. Keep the numbers.
3. Profile and name the costs, largest first. Costs found in the SDK before:
   - work per sample: a dot, hit target, or tooltip for every point;
   - urgent renders above every widget, such as filter controls;
   - context values or props rebuilt each render, which defeat memoized children;
   - objects such as `Intl` formatters rebuilt per call;
   - repeated scans: validating, searching, or converting every row again on each page or render.
4. Fix one cost at a time with [`fast-by-default`](../principles/fast-by-default.md): first change the data structure or when the work happens, then trim the loop. Keep author APIs unchanged unless the cost comes from the API itself.
5. Keep behavior: run the public API workflows for every component you touched, and check loading, refresh, hover, and keyboard behavior in the gallery.
6. Measure again with the same workload, alternating builds over several runs, and report medians before and after ([`prove-it-works`](../principles/prove-it-works.md)). Remove each optimization on its own and measure again; drop the ones that do not help.
7. Verify through [`project-standards`](../../project-standards/SKILL.md), and name what still costs the most.

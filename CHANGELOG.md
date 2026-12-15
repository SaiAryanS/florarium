# Florarium release history

## 3.4.0 — Cinematic Environments · 15 December 2026

This release completes The Living Garden cycle.

- Added eight editable environments, a continuous day clock, directional lighting, atmospheric fading, rain, mist, snow, artistic emission and fireflies.
- Added six camera paths, a silent eight-scene Showcase, optional introduction, field guide and social preview captured from the renderer.
- Added browser-native animated exports in Wallpaper Studio with fixed-time WebM, real-time capture on compatible browsers, growth clips, loop blending, progress and cancellation.
- Shared lighting between WebGL and WebGPU. Reused the physics wind and bounded precipitation buffers. Corrected coverage blending on the transparent WebGL drawing surface.
- Extended version 3 composition data with validated environment settings and camera phase. Older compositions use the original background. The application release number is independent of the composition schema.
- Added [combined workload measurements](BENCHMARKS.md) and timeline, preset and camera regression checks. See [recording limits](README.md#record-a-video) before exporting.

## Earlier Living Garden milestones

- **3.3** introduced five butterfly species, Growth Studio, plant development, pollination, seasonal behaviour and living garden examples.
- **3.2** added wind fields, interactive forces, flexible stems, pollen and shedding.
- **3.0–3.1** introduced the dual rendering architecture and composition sharing.

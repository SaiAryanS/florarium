# Florarium 3.0 · Rendering report

Measured on 14 December 2026 on the same Apple M5 Mac with Safari 27.2 and Brave in headless Chromium 159 mode. The [benchmark](tests/benchmark.html) runs in the browser on a local static origin. [Run instructions](README.md#benchmarks-and-validation) cover reproduction.

## Phase 3.2 environmental physics

The [extended physics checks](tests/physics.html?soak) ran on 14 December 2026 on an Apple M5 in headless Brave 159.1.101.63 at 1280 × 720. WebGL used JavaScript integration and WebGPU used WGSL compute. Both used the same seeded inputs. The particle populations differ where backend limits apply.

Each case advances four simulated seconds before rendering, warms up for 20 frames and times 100 frames including a final queue drain. FPS and mean milliseconds per frame include refresh scheduling. The largest measured callback gaps were 17.60 ms on WebGL and 17.00 ms on WebGPU. These results are near the display cadence and do not establish a maximum throughput or a GPU kernel time.

| Workload | WebGL FPS / ms | WebGL pollen / petals | WebGPU FPS / ms | WebGPU pollen / petals |
| --- | --- | --- | --- | --- |
| Lily with pollen | 59.91 / 16.69 | 262 / 0 | 59.98 / 16.67 | 262 / 0 |
| Lily with petals | 59.92 / 16.69 | 0 / 15 | 59.99 / 16.67 | 0 / 15 |
| Lily in Petal Storm | 59.92 / 16.69 | 493 / 24 | 59.99 / 16.67 | 493 / 60 |
| Storm with moving vortex | 59.96 / 16.68 | 493 / 24 | 60.00 / 16.67 | 493 / 60 |
| Lily at Ultra, maximum rates | 59.93 / 16.69 | 1,098 / 34 | 59.99 / 16.67 | 2,774 / 95 |
| Five mixed emitters | 59.94 / 16.68 | 618 / 24 | 59.98 / 16.67 | 2,397 / 31 |
| Ten mixed emitters | 59.91 / 16.69 | 620 / 24 | 59.99 / 16.67 | 2,398 / 32 |

Counts are live simulated objects at the end of each case, excluding the underlying flower grains. Workloads use High quality except the Ultra row. Gardens use Wildflower Meadow with lily, rose, lotus, sunflower and moth orchid. The ten-plant scene repeats the same five species.

The frozen ten-flower garden rendered and encoded a **3840 × 2160 PNG** in a median **87.60 ms on WebGL** and **148.50 ms on WebGPU**. These are three timed samples per renderer after one warm-up, including tiled rendering, transfer, background and encoding. Disk writes, worker generation and first-time shader compilation are excluded. The live particle arrays matched before and after export and independent preview playback.

Both paths passed the 108,000-step stability test (30 simulated minutes), finite-value, velocity, lifetime and budget checks. The suite also covers all eleven emitter layouts, natural shedding and rebloom, the six presets, cursor forces and adaptive quality using synthetic frame intervals. This is an accelerated stability check. Longer thermal tests and physical phone and tablet tests remain outstanding.

With advanced physics disabled, all 44 same-browser pixel comparisons matched the generators and renderers at revision `5ba8f81`. This covered eleven flowers at mature and 60% bloom, with 480 × 420 WebGL readbacks and WebGPU offscreen tiles at 0.85 seconds. Separately, PNGs saved in an older browser session differed by one level in a small number of channels. The largest mean RGB difference in that comparison was below 0.002 on a 0–255 scale. The browser session also exercised emulated touch input, renderer changes, sharing, pause, reduced motion, morphing, replay and native-resolution downloads.

## Phase 3.1 results

The following sections describe the earlier renderer migration, before the physics work.

### Frame cadence

Each cell reports **frames per second / mean milliseconds per frame** from the final instrumented run. The harness uses a 1280 × 720 drawing buffer, a deterministic animation clock, 20 warm-up frames and 100 timed frames per case. It includes the wait for outstanding GPU work. Refresh scheduling limits these results. They measure application frame cadence, not isolated shader time or maximum throughput.

| Workload | Safari WebGL | Safari WebGPU | Chromium WebGL | Chromium WebGPU |
| --- | ---: | ---: | ---: | ---: |
| Lily at 70% | 59.99 / 16.67 | 59.95 / 16.68 | 59.93 / 16.69 | 59.99 / 16.67 |
| Lily at 100% | 9.40 / 106.36 | 59.99 / 16.67 | 59.97 / 16.68 | 59.99 / 16.67 |
| Wind, bloom and pollen | 59.35 / 16.85 | 59.95 / 16.68 | 59.93 / 16.69 | 59.99 / 16.67 |
| 5 lilies | 59.95 / 16.68 | 59.95 / 16.68 | 60.00 / 16.67 | 60.03 / 16.66 |
| 10 lilies | 59.95 / 16.68 | 59.95 / 16.68 | 59.93 / 16.69 | 60.00 / 16.67 |
| 20 lilies | 60.02 / 16.66 | 59.95 / 16.68 | 59.92 / 16.69 | 59.96 / 16.68 |
| 5 mixed | 59.95 / 16.68 | 59.95 / 16.68 | 59.94 / 16.68 | 60.00 / 16.67 |
| 10 mixed | 59.99 / 16.67 | 59.95 / 16.68 | 59.93 / 16.68 | 59.99 / 16.67 |
| 20 mixed | 59.92 / 16.69 | 59.95 / 16.68 | 59.94 / 16.68 | 60.00 / 16.67 |

### Safari variability

The 9.40 fps sample included a single **8,959 ms gap** between animation callbacks. The same WebGL case measured 59.95 fps in both preceding runs. An earlier Safari WebGPU test measured 15.83 fps (63.17 ms) for five lilies. Its next two runs measured 59.99 and 59.95 fps. Another run measured 10.47 fps (95.51 ms) for the full-density WebGPU lily, which otherwise measured 59.95 and 59.99 fps. The cause of the pauses remains unresolved. The final Chromium run's longest frame callback interval was 18.50 ms.

### Geometry and draw calls

The existing maximum and default density are both 100%. The 70% case provides a second, reduced-density comparison. Both send 373,060 lily grains to the GPU, and the shader rejects the same seeded subset at lower densities. The animated case includes 340 pollen grains.

Garden Studio uses the same density tiers on both backends. Five plants use the entire garden sample, ten use half per plant and twenty use a quarter. The increase in plant count tests instance overhead at roughly constant submitted particle count. Mixed gardens repeat lily, rose, lotus, sunflower and moth orchid.

| Garden | Submitted particles | WebGL draws at 5 / 10 / 20 | WebGPU draws at 5 / 10 / 20 |
| --- | ---: | ---: | ---: |
| Repeated lilies | 932,640 | 15 / 30 / 60 | 3 / 3 / 3 |
| Five varieties | 823,780 | 15 / 30 / 60 | 15 / 15 / 15 |

WebGPU also runs compute dispatches for particle projection. The draw counts refer to render commands. Fewer draws did not yield a meaningful FPS advantage on this display.

## Wallpaper export

Median of three timed 3840 × 2160 lily PNGs after one warm-up. These include offscreen rendering, tile transfer, background composition and PNG encoding, excluding initial geometry generation, pipeline compilation and disk writes.

| Browser | WebGL | WebGPU |
| --- | ---: | ---: |
| Safari | 118.0 ms | 163.0 ms |
| Headless Chromium | 95.7 ms | 141.6 ms |

WebGL completed these exports sooner. WebGPU reads each tile back through a mapped buffer, converts the pixel format and unpremultiplies translucent pixels. Profiling those operations separately is a useful next step.

## Image comparison and recovery

The [comparison gallery](tests/parity.html) uses both original geometry streams with the same seed, camera, settings and animation time. For eleven mature poses, the mean absolute RGB differences ranged from 0.220 to 2.983 on Safari and 0.621 to 4.562 on Chromium, on a 0–255 scale. Safari rendered at 1120 × 1160 before sampling at 560 × 580. Chromium rendered directly at 560 × 580. Compare within each browser. Different sampling, shader arithmetic and edge coverage prevent exact agreement. The lily's fine fibres had the highest mean difference. Custom poses and two directions of the lily–spider lily morph also produced populated frames. All eleven Chromium WebGL reference captures matched their pre-migration PNGs byte for byte.

[Renderer recovery checks](tests/switching.html) passed on both browsers, including simulated missing adapters, repeated-instance selection, backend replacement, device destruction and buffer release. [Studio checks](tests/views.html) covered transparent ultrawide PNG, portrait JPEG, garden export, every encyclopedia model and return to the active studio. WebP was tested in Chromium. Mobile layout and high-DPI checks used emulated viewports. Physical phones and tablets, non-Apple GPUs and sustained thermal behaviour remain untested.

## Change inventory

| Area | Added | Modified |
| --- | --- | --- |
| Native rendering | [backend.js](js/engine/backend.js), [frame.js](js/engine/frame.js), [webgpu.js](js/engine/webgpu.js), [wgsl.js](js/engine/wgsl.js) | [renderer.js](js/engine/renderer.js), [garden-pass.js](js/engine/garden-pass.js), [preview.js](js/engine/preview.js) |
| Application | [diagnostics.js](js/diagnostics.js), [compositions.js](js/compositions.js), [living.css](living.css) | [index.html](index.html), [main.js](js/main.js), [garden.js](js/garden.js), [studio.js](js/studio.js), [selector.js](js/selector.js), [encyclopedia.js](js/encyclopedia.js), [wallpaper.js](js/wallpaper.js), [views.css](views.css) |
| Verification | [benchmark.html](tests/benchmark.html), [benchmark.js](tests/benchmark.js), [parity.html](tests/parity.html), [switching.html](tests/switching.html) | [views.html](tests/views.html) |
| Documentation | This report | [README.md](README.md) |

The original eleven generators, packed geometry format, GLSL source and reference lily remain unchanged. The starting revision was `3b438f4`. It provided the in-memory garden and orchid arrangement. No historical JSON serializer, link codec, undo stack or stored preset library was present. The new importer was checked against the available v2 field layouts. Samples from any separately deployed v2 sharing system would be needed to verify its exact wire format.

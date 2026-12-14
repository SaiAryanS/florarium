# Florarium

Florarium is a client-side WebGL garden with eight procedurally generated flowers. Each plant is drawn with coloured points and thin lines on black. Open the flower studio to change the light-catching pigment, unfold a bud or set the camera in motion. Switching species sends the grains through a drifting cloud before the next flower forms.

## Run locally

From the project directory, start a static file server with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [Florarium](http://127.0.0.1:8000/) in a browser with WebGL and module worker support. Press `Ctrl+C` in the terminal to stop the server.

Any static server that serves JavaScript modules will work. Browsers can block ES modules and workers when opening files directly with `file://`. There is no build step, framework, texture, external model or runtime network service.

## Controls

| Action | Input |
| --- | --- |
| Previous or next flower | Use the arrows beside the name or press ← or → |
| Choose a flower directly | Press a number from 1 to 8 |
| Open the list | Click the flower name or press ↑ or ↓ |
| Navigate the open list | Arrow keys, Home or End |
| Choose or dismiss | Enter or Space selects, Escape dismisses |
| Rotate | Move the pointer or drag a finger on the canvas |
| Pause or resume | Pause button or Space with the list closed |
| Toggle fullscreen | Fullscreen button or F in supporting browsers |
| Open or close the flower studio | Sliders button or S. Escape closes the panel |
| Enter cinematic mode | Framed play button or C |
| Restore the interface | Escape, C, or a click or tap on the cinematic canvas |

Arrow keys adjust a focused slider. Space activates a focused studio control. On narrow screens the studio becomes a scrollable bottom panel. Close it to return to the species selector.

### Flower studio

Each species keeps its own settings until the page reloads. **Reset** restores the selected flower's original palette, full particle count, mature pose, framing and motion. The two playback options for transitions and cinematic cycling apply to the whole collection.

| Control | Behaviour |
| --- | --- |
| Petal colour | Choose a preset, open the custom colour picker with **+**, or select the multicolour swatch for the original. The shader retains brightness, pale edges and vein detail. Stems, leaves, anthers and seed heads keep their own colours. |
| Bloom | Scrub between a developing bud at 0% and the original mature flower at 100%. The slider works while paused. |
| Replay bloom | Starts a new bloom, resuming playback if paused. At 1× it takes 6.5 seconds. Drag the bloom slider to take over. |
| Particle density | Select 10–100% of the original grains. A stable subset keeps the distribution consistent as the plant moves. |
| Camera zoom | Adjust framing from 55% to 225%. |
| Animation speed | Adjust organic motion, pollen, bloom replay and auto rotation from 0.1× to 2×. |
| Wind strength and direction | Add gusts to the native motion. At 0° the gust travels toward positive X, at 90° toward positive Z. |
| Auto rotation | Orbit the plant continuously. Turning it off holds the current angle. Reset returns to the initial angle. |
| Floating pollen | Show drifting golden grains that follow the wind. |
| Particle transitions | Enable the 2.65-second dissolve and reconstruction. Turn it off for immediate switches once the next plant is ready. |
| Cycle in cinematic mode | Advance after 12 seconds with each flower on screen. Off by default. |

**Cinematic mode** hides the controls and moves the camera in a slow arc. Pause and fullscreen shortcuts remain available. Leaving cinematic mode restores the previous interface, including an open studio.

**Pause** freezes the flower, camera animation, bloom replay, cycling and any active transition. Pointer input and studio edits still work. Choosing a new species while paused skips the transition. With reduced motion enabled in the operating system, Florarium starts paused, disables transitions and avoids automatic cinematic camera motion. You can resume, replay a bloom or enable transitions explicitly.

## Collection

The botanical links lead to NC State Extension's photo galleries. They were used to compare the silhouettes, petal folds, foliage and flower centres during development. The engine does not load the photographs.

| Key | Flower and generator | Botanical reference | Details to look for |
| --- | --- | --- | --- |
| 1 | [Lily](js/flowers/lily.js) | *Lilium* | Three open blooms, a wilted flower, a bud and fine connecting threads |
| 2 | [Red spider lily](js/flowers/spider-lily.js) | *Lycoris radiata* | Six recurved blooms on a branching stalk with arcing filaments and golden-red anthers |
| 3 | [Rose](js/flowers/rose.js) | [*Rosa* ‘Mister Lincoln’](https://plants.ces.ncsu.edu/plants/rosa-mister-lincoln/) | A tight spiral of burgundy petals, rolled crimson lips and serrated leaflets |
| 4 | [Lotus](js/flowers/lotus.js) | [*Nelumbo nucifera*](https://plants.ces.ncsu.edu/plants/nelumbo-nucifera/) | Three layers of cupped, pink-tipped petals and a raised golden receptacle with 19 seed sockets |
| 5 | [Cherry blossom](js/flowers/cherry-blossom.js) | [*Prunus × yedoensis*](https://plants.ces.ncsu.edu/plants/prunus-x-yedoensis/) | Branching wood, clusters of five notched petals, pink buds, fine stamens and tumbling petals |
| 6 | [Sunflower](js/flowers/sunflower.js) | [*Helianthus annuus*](https://plants.ces.ncsu.edu/plants/helianthus-annuus/) | Two rows of golden rays and 987 brown and amber florets arranged at the golden angle |
| 7 | [Wisteria](js/flowers/wisteria.js) | [*Wisteria floribunda*](https://plants.ces.ncsu.edu/plants/wisteria-floribunda/) | Six swaying clusters with lavender upper petals, violet keels and tapered tips of closed buds |
| 8 | [Butterfly pea](js/flowers/butterfly-pea.js) | [*Clitoria ternatea*](https://plants.ces.ncsu.edu/plants/clitoria-ternatea/) | Twining shoots, pleated blue fans and folded wings around a pale yellow throat |

The original [lily.html](lily.html) and [preview](preview.png) remain available for comparison.

## Architecture

| Module | Responsibility |
| --- | --- |
| [index.html](index.html), [style.css](style.css), [selector.js](js/selector.js) | Responsive controls, names, keyboard navigation and the species list |
| [studio.js](js/studio.js) | Studio controls, per-species profiles, shared playback options and bloom progress |
| [main.js](js/main.js) | Selection, animation clocks, transitions, cinematic camera, pointer input, pause, fullscreen and context recovery |
| [flowers/index.js](js/flowers/index.js) | Ordered registry of generator modules. The worker sends the UI only names, IDs and camera settings |
| [generate-worker.js](js/generate-worker.js), [geometry.js](js/engine/geometry.js) | Seeded generation off the main thread and transfer of packed vertex arrays |
| [math.js](js/engine/math.js), [petal.js](js/engine/petal.js), [botany.js](js/engine/botany.js) | Local coordinate frames, curved blades, surface sampling, tapered stems, leaves and fine strokes |
| [renderer.js](js/engine/renderer.js), [shaders.js](js/engine/shaders.js) | WebGL buffer ownership, projection, depth, blending, motion and shimmer |

Each generator defines its own flower surfaces and layout. The shared sampler distributes points over those surfaces and shades them from local normals. Strokes share a shimmer phase along their length. The vertex shader handles the common breathing motion and adds species-specific movement for cherry petals and hanging wisteria.

### Bloom and shading

The worker samples each surface once per selection. Each grain stores its mature position, colour, shimmer phase, part identifier with timing offset, closed position and a three-component correction for its curved path. These 14 floats fit in four vertex attributes. Fibres and falling petals use four additional floats for motion. The shader evaluates unfolding before the common wind, shimmer and camera transforms. Slider edits use uniforms and leave the geometry buffers in place.

Each generator defines its own closed shape. Lily petals curl around their local axes and the spider lily extends its filaments late. Rose guard petals open around a spiral, lotus whorls separate around the pod and cherry blossoms open in staggered groups. Sunflower rays unfold from a green head over the developing disk. Wisteria opens down the racemes. The butterfly pea unrolls its standard before spreading its wings.

### Switching and performance

The current plant stays visible while the worker builds the next one. During a transition, WebGL reads both point buffers in pairs using eight vertex attributes. Each endpoint has its own bloom, tint and density. The shader staggers the grains, adds a swirling displacement and interpolates their position and colour. Surplus points reuse partners and fade in or out. Lines, fibres and falling petals fade near the ends of the transition.

Only the current and incoming scenes occupy GPU buffers. Rapid selections shorten the current transition and retain the latest request. Stale worker results are discarded before upload. The renderer deletes outgoing buffers, including optional pollen, on arrival. Context recovery regenerates the selected flower from its seed. The drawing buffer is capped at 2× pixel density and roughly six megapixels. Rendering stops in hidden tabs and when a paused pose settles.

### Add another generator

1. Create a module under `js/flowers/` that exports an object with `id`, `name`, `species`, `seed` and `generate(g)`. See [lotus.js](js/flowers/lotus.js) for an example.
2. Register it in [flowers/index.js](js/flowers/index.js). The list and worker use the same order.
3. Optionally tune `view` for framing, point size, motion and opacity. Set `pointCapacity` near the expected grain count to avoid reallocating the point buffer during generation.

The generator receives `point`, `line`, `fiber`, `fallingPoint`, `rand` and `rnd`. Positions and vectors are XYZ triples with positive Y pointing up. Colours are RGB triples in the range 0–1.

Call `g.petals(center, delay, closed)` before sampling a petal. The `closed(u, v)` callback returns a world-space bud position using the same surface parameters as the open blade. Pass those coordinates to `g.point(position, colour, undefined, u, v)` when sampling manually. Use `g.emerge(center, delay, initialFraction)` for growing stamens and seed structures. Delays are fractions of bloom progress in the range [0, 1). Call `g.endPart()` before returning to static foliage.

For direct use, call `generateFlower(flower, seed)`, pass the resulting batches to `renderer.upload()`, then call `renderer.draw(scene, flower.view, seconds, pointerX, pointerY)`. Pointer coordinates range from −1 to 1. Optional trailing arguments are the studio settings object, orbit angle in radians and a transition object containing the target `scene`, `view`, `settings` and normalized `progress`. Call `renderer.dispose(scene)` when replacing or discarding the plant.

## Validate

Open [WebGL checks and gallery](http://127.0.0.1:8000/tests/webgl.html) with the local server running. The page renders a fixed pose for every species and should report eight passes. Use **Review pose** to compare buds, half-open flowers, mature flowers and a studio preset. The checks cover deterministic finite geometry, original lily counts, nonempty frames, rotation, motion, tint, density, bloom, transitions in both directions, WebGL errors and buffer deletion.

To measure performance locally, record a browser performance trace while switching through all eight species. Compare steady frames with the middle of a transition at the same window size and display scale. Pause in mid-flight, resume and switch several times quickly to check that the latest selection settles correctly.

For visual review, compare the gallery against the linked photographs, then rotate each flower in Florarium. Check the petal profiles, the points where stems meet blooms and the silhouette at both extremes of rotation. Let the cherry blossom run for at least 18 seconds to see a complete fall cycle.

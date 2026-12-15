# Florarium v3.4.0 — Cinematic Environments

Florarium draws eleven procedural flowers with coloured points and thin lines on black. **Flower Studio** lets you study one plant, unfold its buds and watch its grains drift into the next flower. **Garden Studio** lets you arrange independent plants in a shared 3D composition. Open **Wallpaper Studio** to export either workspace, or browse eleven plants and five butterflies in the **Botanical Encyclopedia**. Switch workspaces at the top of the page. Choose the **Florarium** wordmark to change renderers, see performance counters or share a composition. Garden edits and the engine preference persist locally when browser storage is available.

[Phase 3.3](#phase-33-butterflies-and-growth) adds Growth Studio, butterflies and optional living gardens. Phase 3.2 adds optional environmental physics in both editors. Start with **Physics → Environment → Spring Breeze** to see the flowers flex, release pollen and drop individual petals. WebGL is still the default renderer. Select WebGPU under the Florarium wordmark to use native compute.

## Run locally

Serve the project directory with a static file server. With Node.js installed you can use this development-only command.

```sh
npx --yes http-server . -a 127.0.0.1 -p 8000 -c-1
```

Open [Florarium](http://127.0.0.1:8000/) in a browser with WebGL and module worker support. Press `Ctrl+C` in the terminal to stop the server.

Any static server that serves JavaScript modules will work. Browsers can block ES modules and workers when opening files directly with `file://`. There is no build step, framework, texture, external model or runtime network service.

## Cinematic Environments

![Midnight Sanctuary rendered by Florarium with three orchid varieties and butterflies](showcase.png)

Choose **Showcase** or the triangular play icon for an eight-scene tour. It opens immediately and runs silently. Use the arrows or the scene list, pause, go fullscreen or hide the controls. Tap the image or press Escape to bring the controls back. Exit returns to your work. **Open in Studio** brings the example into the relevant editor. Save a JSON backup of work you want to keep before editing a new composition. Reduced motion starts playback paused.

Press **?** for the field guide and shortcuts. The welcome card can be skipped for a visit or dismissed permanently on this browser. Storage restrictions may prevent remembering that choice.

### Lighting, weather and camera

Open the **sun** button or press **E**. Choose a preset, then expand a section to change it. **Original** restores the black background and bypasses the lighting and atmosphere passes. Flower and Garden keep separate settings. Growth and Wallpaper start with a copy and leave the main studio untouched.

| Preset | What to look for |
| --- | --- |
| Golden Hour | Warm directional light and pollen in a slow orbit |
| Midnight Sanctuary | Cool luminous edges and independent firefly flashes |
| Monsoon Garden | Slanted rain, mist, stronger stem movement and low splashes |
| Sakura Twilight | A violet horizon and drifting petals. Pair it with Cherry Blossom Drift |
| Winter Silence | Slow snow, cool highlights and optional frost |
| Orchid Dream | Magenta veins, fog and visiting butterflies |
| Morning Meadow | A gentle flythrough in warm morning light |
| Celestial Garden | Violet emission, a slow camera and floating lights |

- **Time of day** lets you scrub a 24-hour clock or jump between eight landmarks. Cycle speed is measured in simulated hours per second. Pause time holds sunlight independently. Follow ecosystem speed couples the cycle to Living Garden speed and pause. Turn off Custom sky for automatic sky colours.
- **Light & sky** controls exposure, ambient light, temperature, sun direction, rim and the two sky colours. **Finishing** controls glow, bloom and quality. Start with Auto. Try Low for slower devices.
- **Weather & wind** sets rain, mist, snow or clear skies and the shared wind. With an environment active its wind takes priority. Enabled Advanced physics retains its pollen and shedding rates. Garden visitors supplies two butterflies when Living Garden is off. Presets leave the plants in your composition intact.
- **Artistic glow** adjusts emission, pulse timing and fireflies. Bioluminescence is a visual interpretation. The plants shown here do not all emit light in nature.
- **Cinematic camera** adds a repeating movement to manual framing. Choose Slow Orbit, Botanical Close-up, Garden Flythrough, Butterfly Observation, Cinematic Reveal or Static Wallpaper. At normal speed the path lasts 36 seconds. Adjust movement speed and radius, drag to reframe or return to Static Wallpaper for manual control. Large plants can extend past the frame in close-ups.

The [environment module](js/cinema/environment.js) validates controls and smooths between daylight samples, including the wrap through midnight. [Shared shader expressions](js/cinema/light.js) generate the GLSL and WGSL lighting for plants, visitors and airborne particles. Local positions approximate surface directions. Species and point coordinates vary the emission pattern. Rain and snow reuse bounded seed buffers in the WebGPU projection compute pass and WebGL vertex path. Rain glints and frost are temporary highlights. There is no surface water solver or persistent accumulation.

The [compositor](js/cinema/composite.js) draws the gradient behind premultiplied particles and adds moving mist, splashes and depth-weighted fireflies. Firefly paths sample the shared wind field. These atmospheric layers are screen-space effects with limited occlusion. Optional bloom and glow share a reduced-size image. A full wallpaper is assembled before these effects run, keeping tile boundaries out of the finished image.

### Record a video

1. Open **Wallpaper** from a flower or garden. Set an opaque background and use **Environment & camera** to choose a path, weather or day cycle. Play the preview to check movement, then freeze at your preferred starting point.
2. Under **Video settings** choose 1080p at 30 or 60 fps, 1440p or 4K at 30 fps, portrait, ultrawide or the current size. Choose 24, 30 or 60 fps, a duration of 1–60 whole seconds, quality and playback speed. Garden recordings can grow from the beginning. Loop runs one camera cycle and blends the ending into frame one. Flight and particle trajectories can still change at the join.
3. Choose a supported encoder and record. Stay on this tab. Progress includes an estimated time remaining. Cancel discards the clip. The silent download includes the scene, dimensions and requested frame rate in its filename. Desktop and phone animated wallpapers may require platform-specific playback software.

[Recording](js/cinema/video.js) owns a separate renderer and clock. WebCodecs checks the actual configuration, advances at fixed output timestamps and writes VP9 or VP8 into a [video-only WebM](js/cinema/webm.js). Real-time MediaRecorder offers browser-supported H.264 MP4 or VP8 WebM and can skip frames under load. Codec availability depends on browser, operating system, device, secure context and resolution. If encoding fails, try 1080p30 or another listed format. Still image exports remain usable without video APIs.

Use even dimensions up to 4096 pixels per side and 8,294,400 total pixels for video. A 192 MiB compressed-data cap, estimated-size check and encoder queue limit bound recording storage. Additional graphics and browser memory is required. Long or demanding recordings may need lower quality or shorter duration. Fixed timestamps do not guarantee byte-identical output across browsers.

### Deployment and credits

Serve this directory at the site root over HTTPS. In Vercel use the Other framework preset, the repository root, no build command and the root as the output directory. Keep the module and worker paths intact. Check that JavaScript is served with a JavaScript MIME type. The social preview is an actual 1200 × 630 Showcase frame. For crawlers requiring absolute image URLs, set the Open Graph image to the final public origin plus `/showcase.png`.

Florarium grew from [Kenzamn’s Lily Point-Lines](https://github.com/Kenzamn/lily). The original [lily.html](lily.html) remains in the project. See [how the mathematics works](HOW_FLORARIUM_WORKS.md), [release history](CHANGELOG.md) and [measurements](BENCHMARKS.md).

## Phase 3.3 Butterflies and growth

For a quick tour, open **Garden Studio → Living Garden → Butterfly Sanctuary**. The preset replaces the current arrangement. Use Undo to recover the previous plants or save a JSON copy first. The regular garden starts with simulation off, including when opening an older file.

### Growth Studio

Choose the sprout icon, select a species and drag the timeline or choose a milestone. Play, pause and replay are independent of the main studio. Playback takes 28 seconds at 1×. Drag to orbit, use the wheel or Zoom slider to inspect details, and use Pan or Shift-drag to reposition. Roots and Ground show a cutaway with a sparse reference plane. The initial propagation structure remains visible before the shoot emerges. Cinema hides the interface until Escape or a tap. **Open mature flower** opens the fully bloomed plant in Flower Studio. **Add to garden** carries the current age into a new instance.

These are compressed developmental studies. The starting point depends on the plant. Lily and spider lily start from bulbs, lotus from a rhizome, sunflower and butterfly pea from seed. The rose, cherry and wisteria studies use cuttings or a woody branch. The orchids start at a crown or division. Roots on woody fragments represent a simplified cutting study. The lotus ground plane suggests an aquatic substrate. The studies retain the organs available in each mature generator, including leafless scapes and flowering branches. They omit years of tree growth, seedling dependencies, habitat and climate.

### Garden controls

| Control | Behaviour |
| --- | --- |
| Living Garden | Enables development and butterfly rendering. Switching it off restores the underlying composition. |
| Variety and Add | Adds one seeded butterfly per press. Mix varieties freely. Clear butterflies empties the flock. |
| Autonomous flight and decorative pollination | Freeze flight independently or let butterflies wander without seeking flowers. The report counts visits and same-species transfers. |
| Plant growth | Enables the garden clock for marked plants. With no plants marked, the first activation starts all plants at the beginning. |
| Grow and age | In the selected flower inspector, set the plant's age and choose whether it advances. Synchronise ages applies the age slider to every plant. Repeat development restarts the model after a mature hold and closing phase. |
| Seasons | Choose Spring, Summer, Autumn or Winter. Advance seasons blends the last part of each 32-second interval into the next season. |
| Fine adjustments | Tune the population limit, simulation and flight speeds, activity, wing movement, size, tint, attraction and growth rate. Original restores species colours. |
| Pause, Start and Reset | Stop or restart the garden clock. Reset returns to configured plant ages and seeded agents, clearing visit history. The global pause and Physics controls remain available. |
| Florarium → Performance | Inspect active agents, submitted butterfly instances, behaviours, targets, visits, transfers, growing plants, CPU update time including physics, frame intervals and tracked buffer bytes. |

The six editable starting points are **Butterfly Sanctuary** (mixed visitors), **Orchid Haven** (gentle drift), **Spring Awakening** (young plants), **Cherry Blossom Drift** (increased petal release), **Golden Meadow** (active visitors and pollen) and **Eternal Garden** (staggered development with automatic seasons). Presets also set the garden Physics environment. Physics settings persist separately from the garden undo history.

**Artistic** keeps flowers broadly available. **Botanical** applies a more restrictive seasonal profile, including a spring peak for cherry, summer for lotus and sunflower, autumn for spider lily and broader windows for tropical orchids. Temperature, hemisphere, cultivar and local ecology are abstracted. Low seasonal weights suppress bloom, slow growth and approximate dormancy. The cycle also changes foliage colour, flight activity and the falling petal rate when Physics is enabled. Manual season changes apply immediately.

### Butterfly collection

The five insect studies follow the plants in **Encyclopedia**. Search by common name, scientific name or family. Rotate and zoom as for a plant, use Fly or Perch to change the animation, or choose Add to garden. The model shows stylised dorsal markings and combines selected features from both wing surfaces, especially the Common Jezebel.

| Species | Visual reference |
| --- | --- |
| Blue Morpho | [Rainforest Alliance](https://www.rainforest-alliance.org/species/blue-morpho-butterfly/) and [University of Florida](https://ask.ifas.ufl.edu/publication/IN1101) |
| Monarch | [US Fish and Wildlife Service](https://www.fws.gov/species/monarch-danaus-plexippus) |
| Peacock Butterfly | [Woodland Trust](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/animals/butterflies/peacock) |
| Common Jezebel | [Directorate of Forest Education, India](https://dfe.gov.in/uploads/documents/titli-the-dancing-wings-doon-publication-0106-2023.pdf#page=105) |
| Lime Butterfly | [University of Florida](https://ask.ifas.ufl.edu/publication/IN786) and [Directorate of Forest Education, India](https://dfe.gov.in/uploads/documents/titli-the-dancing-wings-doon-publication-0106-2023.pdf#page=90) |

### How the ecosystem works

- [Butterflies](js/life/butterflies.js) samples independent forewing and hindwing surfaces. Radial coordinates control the margin, veins, spots and pigments. Ellipsoids and strokes form the body, legs and antennae. The shaders rotate paired hinges with a lag between forewing and hindwing. Morpho iridescence is a colour approximation.
- [Flight](js/life/flight.js) runs seeded CPU steering in bounded steps of at most 1/60 second. A spatial grid limits separation checks. Agents use the Physics air field, approximate other open flower heads as obstacles and score up to six moving pollen sites per plant using distance, maturity, accessibility, illustrative preferences, recent visits and replenishing nectar. The original instance matrix identifies the target through edits. Removal invalidates it.
- **Explore → Discover → Approach → Land → Feed → Collect → Depart → Explore**. A gold particle puff marks collection. A transfer requires a subsequent visit to a different plant of the same model species. Botanical mode excludes fruit-feeding Morphos from visits. The preference weights are artistic choices. Counts describe animation events only. They cannot establish fertilisation, fruit set, seed viability or new plants.
- [Growth](js/life/growth.js) schedules stem samples and leaf attachments once in the garden worker. Negative ranks encode onset and tissue type. Positive ranks remain available for natural petal shedding. GLSL and WGSL progressively reveal branches, unfold leaves from their bases, develop the bud pigment and reuse the existing floral opening curves. [Ecosystem](js/life/ecosystem.js) applies the per-species seasonal weights and transient ages. The mature single-flower pass bypasses these controls.
- [Rendering](js/life/render.js) caches geometry by species and detail, packs parameters into the otherwise unused matrix row on draw-only copies and shares the existing scene depth and camera. WebGPU batches copies through the plant projection pipeline. WebGL uses ANGLE instancing when available and individual draws otherwise. The upper limits are 50 and 24 agents respectively, with a lower active budget after sustained slow frames. Hidden tabs suspend animation. Reduced motion starts the studios paused.
- **Wallpaper** copies the current plant poses, wing angles, positions and seasonal appearance alongside the isolated Physics snapshot. Live editing stays suspended during the modal. The wallpaper Play control advances the existing wind and particle preview while the captured ecosystem pose stays fixed. Every export tile uses the same pose.
- **Links and JSON** save ages, growth flags, seeds, season settings and the configured flock. Local storage updates on edits. Reloading starts a new flight from the seed. Exact agent trajectories, elapsed seasonal phase, nectar, visits and GPU buffers remain transient. Use a wallpaper for a frozen picture.

Run `node tests/life.mjs` for the seeded soak and compatibility checks. Inspect the [paired studies](tests/studies.html), then run the [browser tests and benchmark](tests/life.html?run). See [measurements and limits](BENCHMARKS.md#phase-33-living-garden).

## Rendering engine

Open **Florarium ▾ → Rendering engine** in either studio. Switching preserves flower settings, camera, pause state, morph progress, garden instances and selection. The previous renderer stays active while a worker prepares the new buffers. Preferences are saved under `florarium.renderer` on this origin.

| Choice | Behaviour |
| --- | --- |
| WebGL | Default and compatibility renderer. Uses WebGL 1 and GLSL. |
| Auto | Tries a WebGPU adapter, checks the required limits, requests a device and compiles the pipelines. Uses WebGL if any step fails. |
| WebGPU | Explicitly requests the same native path. An unavailable device or failed configuration displays a message and leaves WebGL active. |

Use HTTPS or a loopback origin for WebGPU. The browser, OS and graphics driver must expose a suitable adapter. The app uses API capability checks. No optional adapter features are required. All pages and ES modules can be served statically on Vercel with the repository root as the output and no build command.

**Performance** is collapsed by default. FPS and mean frame interval come from rendered animation frames in the main studio. Paused and idle periods show a dash. The panel counts submitted point instances before shader rejection, render draw calls, loaded plants and tracked buffer allocations. Buffer totals exclude textures, driver overhead, other contexts and browser memory. The WebGPU section lists reported adapter features and selected device limits.

### Sharing and local data

The environment field stores lighting, weather, fireflies, the selected preset, camera path, phase and solar hour. The two local profiles use florarium.environment.flower and florarium.environment.garden and save on edits. Links capture the current clock. Camera easing, particle positions and flight history are transient.

- **Copy link** puts the current studio configuration in a URL fragment. Anyone with the link can read it. Very large gardens are better shared as files.
- **Save JSON** downloads the composition. **Open JSON** validates and restores it. The renderer preference stays local. Links and JSON represent an editable flower or garden, with animation clocks restarting on a fresh visit. For a frozen frame, use Wallpaper Studio.
- Version 3 records use `mode`, `version` and either a flower `id` and `settings` or a garden `items` array with per-instance transforms, tint, bloom, phase and name. The importer accepts unversioned and version 2 records, including the v2 flower settings, nested flower IDs and garden snapshot matrices. The v2 checkout contained no published serialization or link format, so unknown legacy URL encodings remain unverified.
- The garden is saved under `florarium.garden`. Opening a shared garden link leaves the local copy intact until the first edit. Use JSON for a durable backup. Flower settings, undo history and wallpaper adjustments remain session-local.

- Each workspace saves an independent physics configuration under `florarium.physics.flower` or `florarium.physics.garden`. The `physics` field in links and JSON includes the validated controls and an unsigned random seed. Earlier v2 and v3.1 compositions without this field open with advanced physics off. Shared links leave saved physics preferences untouched until edited.
- A seed reproduces the sequence of random choices given the same simulation steps, plant order, quality and inputs. Frame timing, interaction, backend budgets and bloom history can change the outcome. Particle arrays, spring displacement, camera gestures in progress and missing petals are transient. Export a wallpaper to keep an exact frame.

## Controls

Both workspaces support pause, fullscreen and cinematic mode. In Garden Studio, cinematic mode moves around the composition and hides the selection label and editor. Automatic species cycling applies only to Flower Studio.

### Flower Studio

| Action | Input |
| --- | --- |
| Previous or next flower | Use the arrows beside the name or press ← or → |
| Choose a flower directly | Press 1–9 for the first nine entries, 0 for Cattleya or the minus key for Dendrobium |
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

### Customisation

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

### Garden Studio

The first visit opens an editable arrangement of the three orchids. Choose **Clear garden** and confirm to start with an empty scene. The layers button shows or hides the editor. On phones, scroll inside the lower panel to reach the transform, colour and bloom controls.

| Action | Input |
| --- | --- |
| Add a plant | Choose **Add flower** and pick any of the eleven varieties. Add the same variety as often as you like. |
| Select | Click or tap the visible plant, or choose its row in the garden list. The list also reaches plants hidden behind others. |
| Move | Drag the plant in the plane of the camera. Use the X, Y and Z fields to set its world position precisely. In the initial view, positive X goes right, Y goes up and Z comes toward you. |
| Rotate and resize | Enter X, Y and Z rotation angles in degrees and drag **Scale**. |
| Recolour and bloom | Choose **Petal colour** or **Original**, then scrub **Bloom**. These edits affect only the selected instance. |
| Rename | Edit the name above its botanical label. |
| Duplicate or remove | Use the overlapping squares or trash button beside the name. A copy starts beside its source and can be edited independently. |
| Inspect the scene | Drag empty space to orbit. Scroll or use − and + to zoom. Press the zoom percentage to restore the original camera. |
| Bouquets | Choose Orchid trio, Summer sun or Crimson dusk. Undo restores the previous arrangement. |
| Undo and redo | Use the buttons or Ctrl/⌘ Z and Ctrl/⌘ Shift Z outside text fields. Up to 64 edits are kept during the session. |
| Clear | Choose **Clear garden** and confirm. Cancel or Escape preserves every plant. |

### Physics in both studios

Open the sliders in Flower Studio or the layers panel in Garden Studio, then expand **Physics**. Enable **Advanced physics** or pick an environment. Each preset remains editable. Pause freezes the simulation as well as the plant. Reduced-motion preferences start the app paused. The original wind, pollen and cherry petal effects return when advanced physics is off. While it is on, the physics controls replace those effects for the whole workspace.

| Environment | Starting conditions |
| --- | --- |
| Still Garden | Almost still air, gentle pollen drift and no petal release |
| Spring Breeze | Soft directional airflow, occasional gusts and light shedding |
| Wildflower Meadow | Variable crosswinds and plentiful pollen from open flowers |
| Petal Storm | Strong gusts, turbulence, faster flutter and frequent release |
| Weightless Dream | Very low gravity and a slow swirling drift |
| Midnight Drift | Slow, quiet air with luminous pollen |

- **Air & movement** adjusts simulation speed separately from bloom and camera playback. Set wind strength, direction (0° toward +X, 90° toward +Z), turbulence, gust intensity, frequency and flexibility. Strength and direction ease toward the new values.
- **Pollen** sets a base rate in grains per simulated second. Density scales emission and reduces the available pollen budget below 100%. **Falling petals** sets the rate, maximum live petals, gravity, air resistance and flutter. Rates grow with the square root of the number of eligible flowers, subject to the quality limits. Air resistance also affects pollen.
- **Decorative** releases smaller copies of sampled blades. **Natural** removes each released surface, including its veins and hairs, in a seeded order. Roses release the outer layers first. Near-full bloom is required. Returning below half bloom restores the plant. Changing shedding mode starts a fresh simulation.
- **Pointer forces** offers Repel, Attract, Vortex and Wind Brush. Press and drag on the canvas with a mouse, pen or finger. Adjust strength and radius in world units. The active tool takes over scene drags. Choose Off, tap the tool name marked × or press Escape to resume selection and orbit. The object list and editor remain usable.
- **Clear particles** empties both pools, restores any shed petals and restarts the springs and emission sequence. Pause first to keep the scene empty. **Reset physics** restores the default controls and disables the simulation.

**Particle quality** sets separate limits on live pollen and detached petals. The petal slider can impose a smaller limit. Each petal is a surface made of many coloured grains.

| Quality | WebGPU pollen / petals | WebGL pollen / petals |
| --- | --- | --- |
| Low | 384 / 14 | 144 / 8 |
| Medium | 1,050 / 32 | 320 / 16 |
| High | 2,400 / 60 | 620 / 24 |
| Ultra | 6,000 / 96 | 1,100 / 36 |

Auto starts at Medium. Sustained slow frames lower the budget. Several seconds of faster frames with a busy pool allow it to recover. A cooldown limits changes. Device capabilities, viewport pixels and plant count limit the highest automatic tier. The Performance panel shows the resolved tier, active counts, effective budget, fixed timestep, cumulative simulation dispatches and simulation allocations separately from the flower buffers. FPS and frame interval measure animation callbacks. No GPU time is inferred.

### Wallpaper Studio

Open **Wallpaper** (the landscape icon) from either workspace. The preview starts frozen at the current flower or garden pose. It keeps the original colours, bloom progress, camera angle and animation time, including a paused particle transition. The subject is framed for the new aspect ratio. Edits here and playback in this view are local to the wallpaper.

| Action | Input |
| --- | --- |
| Choose a size | Select a preset, or enter a custom width and height in pixels. The double arrow swaps the axes. |
| Orbit | Drag the image in Orbit mode or focus it and use the arrow keys. |
| Pan | Choose Pan or hold Shift while dragging or using the arrow keys. |
| Zoom | Scroll over the image or use the Zoom slider. Reset view returns to the incoming camera. |
| Adjust appearance | Change density, brightness and background. Bloom adds light around highlights, Glow adds a wider halo and Vignette darkens edges. |
| Simulated particles | Wallpaper opens with a private copy of the current particle positions, colours, ages, spring pose and shed petals. Playback advances this copy. Camera adjustments and export keep the simulation fixed. Closing returns to the original scene. |
| Pick a frame | Choose Play and then Freeze. Export also captures a moving preview at its current pose. |
| Check placement | Device frame and Safe area are approximate visual guides. Preview hides the interface and guides. Tap the image or press Escape to return. |
| Download | Select PNG, JPEG or WebP where available. JPEG and WebP have adjustable quality. Transparency selects PNG. |
| Return | Use × or Escape. The original studio retains its camera, playback and edits. |

Desktop presets cover Full HD, QHD, 4K UHD, 3440 × 1440 and 5120 × 1440. Apple presets cover both MacBook Air sizes, 14- and 16-inch MacBook Pro, iPhone 16 Pro and 10.9-inch iPad Air. Square and portrait presets are also available.

Custom sizes accept whole numbers from 64 to 16,384 pixels on each axis, up to 24 megapixels total to bound canvas and encoding memory. Browser and device limits can be lower. Reduce the size if the browser cannot allocate or encode the image. File names include the flower or garden and its dimensions. The device surround, safe area, transparency grid and controls never enter the file.

### Botanical Encyclopedia

Choose **Encyclopedia** (the book icon) to study the active species or the selected garden plant in its original colours. Use the index and search by name, scientific name or family on wide screens. Smaller layouts offer a drop-down and previous/next buttons. Left and right arrows browse entries. When the model has focus, the arrows turn it instead. Drag to rotate, scroll to zoom or pause to examine the details.

Choose **Bloom** to replay the specimen’s unfolding or **Open in Studio** to customise that variety. Each entry includes the family, geographical range, flowering season, colours, identifying features, cultural associations, a field note and linked references. Flowering times vary with climate and cultivation. The model and text load locally. Opening a reference visits the publisher in a new tab.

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
| 9 | [Moth orchid](js/flowers/phalaenopsis.js) | [*Phalaenopsis*](https://plants.ces.ncsu.edu/plants/phalaenopsis/) | Arching spike, broad lateral petals, three sepals, spotted lips and basal leaves |
| 0 | [Cattleya orchid](js/flowers/cattleya.js) | [*Cattleya*](https://plants.ces.ncsu.edu/plants/cattleya/) | Ruffled lavender petals and a projecting magenta trumpet with a golden throat |
| − | [Dendrobium orchid](js/flowers/dendrobium.js) | [*Dendrobium*](https://plants.ces.ncsu.edu/plants/dendrobium/) | Jointed canes, narrow tepals and small violet-eyed blooms |

The original [lily.html](lily.html) and [preview](preview.png) remain available for comparison.

## Architecture

| Module | Responsibility |
| --- | --- |
| [index.html](index.html), [style.css](style.css), [selector.js](js/selector.js) | Responsive controls, names, keyboard navigation and the species list |
| [studio.js](js/studio.js) | Studio controls, per-species profiles, shared playback options and bloom progress |
| [garden.js](js/garden.js), [garden.css](garden.css) | Composition, plant list, independent edits, camera input and lifetime of shared garden buffers |
| [garden-pass.js](js/engine/garden-pass.js) | Model and camera matrices, depth-aware drawing and picking |
| [wallpaper.js](js/wallpaper.js), [views.css](views.css) | Resolution presets, camera controls, framing guides, image encoding and responsive layouts |
| [preview.js](js/engine/preview.js), [finish.js](js/engine/finish.js) | Isolated preview renderer, tiled projection, transparency, lighting and background composition |
| [encyclopedia.js](js/encyclopedia.js), [botanical-records.js](js/botanical-records.js) | Interactive specimens, local botanical records and references keyed by generator ID |
| [main.js](js/main.js) | Workspace switching, selection, animation clocks, transitions, cinematic camera, pointer input, pause, fullscreen and context recovery |
| [flowers/index.js](js/flowers/index.js) | Ordered registry of generator modules. The worker sends the UI only names, IDs and camera settings |
| [generate-worker.js](js/generate-worker.js), [geometry.js](js/engine/geometry.js) | Seeded generation off the main thread and transfer of packed vertex arrays |
| [math.js](js/engine/math.js), [petal.js](js/engine/petal.js), [botany.js](js/engine/botany.js) | Local coordinate frames, curved blades, surface sampling, tapered stems, leaves and fine strokes |
| [backend.js](js/engine/backend.js), [frame.js](js/engine/frame.js) | Backend choice, canvas migration, shared projection, density rules, pollen and material parameters |
| [webgpu.js](js/engine/webgpu.js), [wgsl.js](js/engine/wgsl.js) | Native WebGPU device, compute projection, instanced grains and lines, picking and readback |
| [simulation.js](js/physics/simulation.js), [field.js](js/physics/field.js) | Fixed steps, emitter scheduling, plant springs, world-space wind, camera rays and quality adaptation |
| [gpu.js](js/physics/gpu.js), [cpu.js](js/physics/cpu.js) | WGSL simulation and instanced rendering, reduced-budget CPU integration and WebGL point rendering |
| [panel.js](js/physics/panel.js), [settings.js](js/physics/settings.js) | Shared physics controls, presets, interaction modes, persistence and validation |
| [diagnostics.js](js/diagnostics.js), [living.css](living.css) | Engine settings, frame counters and sharing controls |
| [compositions.js](js/compositions.js) | Versioned composition data, bouquet presets, share links and JSON transfer |
| [renderer.js](js/engine/renderer.js), [shaders.js](js/engine/shaders.js) | WebGL buffer ownership, projection, depth, blending, motion and shimmer |

Each generator defines its own flower surfaces and layout. The shared sampler distributes points over those surfaces and shades them from local normals. Strokes share a shimmer phase along their length. The vertex shader handles the common breathing motion and adds species-specific movement for cherry petals and hanging wisteria.

### Dual rendering path

The live engine exposes upload, draw, garden draw, pick, resize and disposal operations. Its registry retains generator requests for each live scene. During a change of backend those requests rebuild the deterministic buffers on a fresh canvas. Stable scene identities keep references from the active animation, garden copies and incoming morph intact. Old buffers, contexts and devices are released after the swap. If a device is lost, the app rebuilds the main studio in WebGL. An open preview closes on that recovery path.

Both backends consume the worker’s 15-float grain and 19-float animated streams. WebGPU stores those streams directly. A compute dispatch evaluates each grain’s deformation once, using a second dispatch dimension for copies. It writes projected centres, sizes and colours into a reusable storage buffer that doubles as an instanced vertex buffer. Four vertices per grain form a camera-facing strip. Four-sample antialiasing softens edges. Strokes remain line lists. Separate passes preserve depth writes for opaque grains and alpha blending for fine details and pollen.

WebGPU batches copies by species and uploads small per-draw uniforms and per-instance storage records. A 15 × 15 ID pass supports depth-aware picking. The pointer handler retains a pending drag while the GPU returns the hit. The picker includes the current bend and shedding mask. Airborne particles never intercept selection.

### Simulation and compute

The worker records pollen sites at anthers, disk florets, orchid columns and flower throats. Where the model has no exposed stamens, a site follows the bloom centre or inner petals. Each petal gets a separate shedding rank and a deterministic sample of its original XYZ and RGB grains. Samples follow the same bloom, colour and instance transforms as the source. Sampling uses a separate random sequence so the reference geometry is unchanged.

A fixed 1/60-second clock runs at most six substeps per frame. Excess time is discarded after a stall. A shared field combines directional wind, height variation, travelling shear waves, local gusts and cursor forces. Per-instance spring and damper pairs run in JavaScript and feed the GLSL and WGSL deformation paths. Anchored stems bend progressively toward the head. The second spring trails the first. Each species has its own root, compliance, damping, flutter and petal mass. Wisteria hangs from above. Emission pauses during morphs while existing particles continue in world space.

The CPU schedules seeded births and recycles slots by lifetime. WebGPU keeps position, age, velocity, lifetime, tint, opacity, mass, drag, seed, diameter, rotation, spin, type and birth delay in 80-byte storage records. A compact active list excludes expired slots. The **simulate** compute pipeline initializes newborns and integrates gravity, buoyancy, flutter, wind and pointer forces in groups of 128. Implicit drag and a velocity bound keep the steps stable. The queue orders this work before projection and an instanced, depth-tested translucent draw. The renderer consumes the same particle storage directly. Diagnostics use the lifetime schedule without reading positions back.

WebGL uses the same schedule with smaller budgets. JavaScript integrates the particles in typed arrays and projects the assembled grains through one dynamic WebGL point draw. Both paths increase the sample count for full-size natural petals. Changing renderers retains settings and composition, clears the transient simulation and releases the old buffers. Hidden tabs stop stepping. Wallpaper playback clones the schedule and uses device-to-device copies on WebGPU or typed-array copies on WebGL. Export tiles share one frozen pose and projection.

### Bloom and shading

The worker samples each surface once per selection. Each grain stores its mature position, colour, shimmer phase, part identifier with timing offset, closed position and a three-component correction for its curved path. The shedding rank occupies the fourth component of the arc attribute. These 15 floats fit in four vertex attributes. Fibres and falling petals use four additional floats for motion. The shader evaluates unfolding before the common wind, shimmer and camera transforms. Slider edits use uniforms and leave the geometry buffers in place.

Each generator defines its own closed shape. Lily petals curl around their local axes and the spider lily extends its filaments late. Rose guard petals open around a spiral, lotus whorls separate around the pod and cherry blossoms open in staggered groups. Sunflower rays unfold from a green head over the developing disk. Wisteria opens down the racemes. The butterfly pea unrolls its standard before spreading its wings.

The orchids share a [local coordinate frame and column](js/flowers/orchid.js). Each generator constructs its own petals, sepals, lip, foliage and closed poses. Moth orchids open along the arch. The Cattleya lip flares after the sepals separate. Dendrobium florets unfold progressively along each cane.

### Switching and performance

The current plant stays visible while the worker builds the next one. During a transition, WebGL reads both point buffers in pairs using eight vertex attributes. Each endpoint has its own bloom, tint and density. The shader staggers the grains, adds a swirling displacement and interpolates their position and colour. Surplus points reuse partners and fade in or out. Lines, fibres and falling petals fade near the ends of the transition.

Flower Studio keeps the current and incoming scenes in GPU buffers. Rapid selections shorten the current transition and retain the latest request. Stale worker results are discarded before upload. The renderer releases outgoing scene buffers on arrival. WebGPU keeps a small shared pollen stream and reusable projection workspace until renderer disposal. Context recovery regenerates the selected flower from its seed. The drawing buffer is capped at 2× pixel density and roughly six megapixels. Rendering stops in hidden tabs and when a paused pose settles.

### Multi-flower rendering

Garden Studio uses the active backend and the same generator registry. Its worker builds a separate, lighter representation once per active variety. It samples points in small groups with seeded offsets and packs them in four layers. The renderer can draw a shorter prefix in larger compositions while keeping coverage across the whole plant. Flower Studio retains its original full-resolution geometry.

Each instance owns its name, transform, 4 × 4 model matrix, bloom progress, tint and animation phase. Copies share the species buffers. The shader applies local deformation before the model transform. All plants share the same camera and depth buffer. Opaque grains render first, followed by the fine translucent lines and fibres.

A pointer press renders instance IDs into a temporary 15 × 15 pixel framebuffer with its own depth attachment. The closest visible sample identifies the plant. Dragging uses the inverse camera rotation at the selected depth. The renderer releases the picking attachments after the press. Removing the last instance of a variety frees its garden buffers. Clearing or leaving Garden Studio releases all garden buffers. Re-entering rebuilds the saved in-memory composition.

### Preview and export rendering

Both views suspend the active studio clock. WebGL uses a detached context and WebGPU shares the active device and compiled pipelines with independent offscreen attachments. A module worker rebuilds the deterministic geometry once per distinct species in the view. Garden copies share the same buffers and keep their own matrices, bloom values, tints and phases. Closing the view stops its worker and animation, frees its buffers and releases the large image surfaces.

During interaction the wallpaper uses a smaller live rendering. When the camera settles on a frozen frame, the renderer projects every point and line at the requested pixel dimensions. The print shader crops that projection into overlapping tiles bounded by the device limits and 2048 pixels per side. All tiles use one clock and point scale. The overlap preserves particles at the edges.

The renderer blends into premultiplied transparent tiles. WebGPU resolves to a single-sample texture, copies rows into a mapped staging buffer with [256-byte row alignment](https://www.w3.org/TR/webgpu/#abstract-opdef-validating-linear-texture-data), strips padding, converts BGRA when necessary and restores straight alpha for ImageData. The browser copies the tiles into a top-left-oriented 2D canvas, then applies light effects and the backdrop across the assembled image. The encoder uses this full-resolution canvas directly. The main studio's drawing buffer, camera and viewport stay independent.

### Add another generator

1. Create a module under `js/flowers/` that exports an object with `id`, `name`, `species`, `seed` and `generate(g)`. See [lotus.js](js/flowers/lotus.js) for an example.
2. Register it in [flowers/index.js](js/flowers/index.js). The list and worker use the same order.
3. Add a matching ID in [botanical-records.js](js/botanical-records.js) for the encyclopedia, including the sources used.
4. Optionally tune `view` for framing, point size, motion and opacity. Set `pointCapacity` near the expected grain count to avoid reallocating the point buffer during generation.

The generator receives `point`, `line`, `fiber`, `fallingPoint`, `rand` and `rnd`. Positions and vectors are XYZ triples with positive Y pointing up. Colours are RGB triples in the range 0–1.

Call `g.petals(center, delay, closed)` before sampling a petal. The `closed(u, v)` callback returns a world-space bud position using the same surface parameters as the open blade. Pass those coordinates to `g.point(position, colour, undefined, u, v)` when sampling manually. Use `g.emerge(center, delay, initialFraction)` for growing stamens and seed structures. Delays are fractions of bloom progress in the range [0, 1). Call `g.endPart()` before returning to static foliage.

For direct use, call `generateFlower(flower, seed)`, pass the resulting batches to `renderer.upload()`, then call `renderer.draw(scene, flower.view, seconds, pointerX, pointerY)`. Pointer coordinates range from −1 to 1. Optional trailing arguments are the studio settings object, orbit angle in radians and a transition object containing the target `scene`, `view`, `settings` and normalized `progress`. Call `renderer.dispose(scene)` when replacing or discarding the plant.

## Benchmarks and validation

Run the [combined environment benchmark](http://127.0.0.1:8000/tests/life.html?cinema) in a visible tab. Run `node tests/cinema.mjs` for timeline, loop and import checks and `node tests/life.mjs` for seeded flight and seasonal tests.

Open [Physics checks and benchmark](http://127.0.0.1:8000/tests/physics.html) and choose **Start checks**. Keep the tab visible. Inspect the rendered gallery for both backends. The suite exercises all eleven species, natural shedding, rebloom, six presets, cursor forces, synthetic adaptive-quality intervals and 7,200 fixed steps. Only the test copies GPU storage back to check finite values and the speed bound. It times 100 frames after 20 warm-ups for each of seven workloads at 1280 × 720, then measures three warm 4K garden PNG exports and checks that playback leaves the live pool intact. Use [the extended run](http://127.0.0.1:8000/tests/physics.html?soak) for 108,000 steps, equivalent to 30 minutes of simulated time. A browser without WebGPU can run the WebGL portion. See [the physics measurements](BENCHMARKS.md#phase-32-environmental-physics).

Open [Renderer benchmark](http://127.0.0.1:8000/tests/benchmark.html), keep the tab visible and choose **Run comparison**. Close other intensive graphics workloads, use the same power and display settings and repeat the run. The harness uses fixed camera and animation samples at 1280 × 720, warms each case for 20 frames, times 100 frames and waits for outstanding GPU work. It tests 70% and 100% density, wind with bloom and pollen, repeated and mixed gardens of five, ten and twenty plants, then measures three warm 4K PNG exports per backend. See [the measured results and limitations](BENCHMARKS.md).

- [Side-by-side comparison](http://127.0.0.1:8000/tests/parity.html) renders the eleven species, three customised poses and both directions of a morph. Check the images as well as the RGB differences.
- [Renderer recovery checks](http://127.0.0.1:8000/tests/switching.html) exercise unavailable adapters, switching, repeated-instance picking, intentional device loss and buffer cleanup inside the test page.

## WebGL and studio checks

Open [WebGL checks and gallery](http://127.0.0.1:8000/tests/webgl.html) with the local server running. The page renders a fixed pose for every species and should report eleven flower passes and one garden pass. Use **Review pose** to compare buds, half-open flowers, mature flowers and a studio preset. The checks cover deterministic finite geometry, original lily counts, nonempty frames, rotation, motion, tint, density, bloom, transitions in both directions, WebGL errors and buffer deletion. The garden check renders two overlapping sunflowers from one scene and verifies that selection follows depth even when draw order reverses.

Open [Wallpaper and encyclopedia checks](http://127.0.0.1:8000/tests/views.html) to run the browser integration tests. They capture downloads in memory, compare decoded native-resolution scanlines with the preview, check alpha and image formats, render every encyclopedia entry and verify restoration of the studio and garden. Leave the tab visible until the studio restoration check completes.

To measure performance locally, record a browser performance trace while switching through all eleven flowers. Repeat with multiple garden instances at the same window size. Compare steady frames with the middle of a transition at the same window size and display scale. Pause in mid-flight, resume and switch several times quickly to check that the latest selection settles correctly.

For visual review, compare the gallery against the linked photographs, then rotate each flower in Florarium. Check the petal profiles, the points where stems meet blooms and the silhouette at both extremes of rotation. Let the cherry blossom run for at least 18 seconds to see a complete fall cycle.

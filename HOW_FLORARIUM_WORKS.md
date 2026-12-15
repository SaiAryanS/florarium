# How Florarium works

*A beginner’s guide to the flower mathematics, WebGL, WebGPU and physics in Florarium v3.0, Phase 3.2.*

Pick a cherry blossom and look at the little dip at the tip of each pink petal. In [the generator](js/flowers/cherry-blossom.js), that dip has a name, `notch`. It comes from a single equation. Change the number `0.134` in that equation and you change how deeply the petal splits.

That’s the idea behind **procedural geometry**. You describe how a shape grows across space. The computer evaluates that description at thousands of locations, colours the resulting points and draws them from your chosen angle.

## Contents

1. [From a click to a flower](#from-a-click-to-a-flower)
2. [What WebGL does](#what-webgl-does)
3. [Building a petal from two numbers](#building-a-petal-from-two-numbers)
4. [Arranging petals and bending stems](#arranging-petals-and-bending-stems)
5. [The mathematics of eleven flowers](#the-mathematics-of-eleven-flowers)
6. [Colour, lighting and shimmer](#colour-lighting-and-shimmer)
7. [How the GPU draws the points](#how-the-gpu-draws-the-points)
8. [Rotation, perspective and Garden Studio](#rotation-perspective-and-garden-studio)
9. [Blooming and morphing](#blooming-and-morphing)
10. [Wind, springs and airborne particles](#wind-springs-and-airborne-particles)
11. [WebGPU and performance](#webgpu-and-performance)
12. [Wallpapers and shared gardens](#wallpapers-and-shared-gardens)
13. [Where to start reading the code](#where-to-start-reading-the-code)

> **Reading tip** · If you’re new to the maths, read the explanation below each equation first. The short code examples are simplified unless identified as project code. In JavaScript, `**` means “raised to a power” and `Math.PI` is π.

## From a click to a flower

When you select a rose, the browser has two different jobs. It needs to **build the rose once** and then **draw it repeatedly** as it moves.

```text
Choose Rose in the interface
         │
         ▼
JavaScript asks a background worker to generate the plant
         │
         ▼
The rose generator samples petals, leaves and stems
         │
         ▼
The worker returns packed arrays of points and lines
         │
         ▼
The renderer uploads those arrays to GPU memory
         │
         ▼
Each frame ──► update motion ──► project points ──► draw pixels
     ▲                                                    │
     └──────────────── while playing ──────────────────────┘
```

[HTML](index.html) provides the canvas and controls. [CSS](style.css) positions them. [JavaScript](js/main.js) handles your input and advances the animation clock. A [Web Worker](js/generate-worker.js) runs the expensive geometry calculations separately so the interface can stay responsive.

The generator uses a **seed**, a starting number for a repeatable sequence of pseudorandom values. This lets petals vary in size and orientation while keeping the same plant recognizable every time it’s rebuilt.

## What WebGL does

**WebGL stands for Web Graphics Library.** It’s a browser interface that lets JavaScript send data and drawing instructions to the graphics processing unit, or GPU.

A minimal page needs a drawing surface.

```html
<canvas id="flower"></canvas>
```

JavaScript can ask the browser for a WebGL drawing context.

```js
const canvas = document.getElementById("flower");
const gl = canvas.getContext("webgl");
```

The context provides operations for creating buffers, compiling small GPU programs and drawing geometry. Florarium mainly draws coloured points and thin lines. A point represents a location in the model. A pixel is a location on your screen. One point can cover several pixels, and many points can overlap on the same pixel.

**Why use a GPU?** The lily contains 373,060 surface points. Drawing all of them at 60 frames per second means processing about 22.4 million point positions per second, before counting the lines. A GPU can perform the same calculation on many points in parallel.

The CPU runs the application logic, coordinates work and handles input. The GPU transforms the geometry and draws the image. With WebGPU enabled, it also integrates the airborne particles.

## Building a petal from two numbers

A point in 3D has three coordinates, written as `[x, y, z]`. In the initial view, positive X goes right, positive Y goes up and positive Z comes toward you.

A **parametric surface** is a function that turns two numbers into one 3D position.

- **u** runs from 0 at the base to 1 at the tip.
- **v** runs from −1 at one edge through 0 at the centre to +1 at the other edge.

```text
                 Tip, u = 1
                     ▲
                  .-' '-.
                .'       '.
    v = −1     /     │     \     v = +1
               \     │     /
                '.   │   .'
                  '-.│.-'
                     ●
                Base, u = 0
```

Here’s a simple petal you can reason through by hand.

```js
function petal(u, v) {
  const span = Math.sin(Math.PI * u);
  const x = 1.5 * u;
  const y = 0.5 * span * v;
  const z = 0.4 * u ** 2 + 0.2 * v ** 2 * span;
  return [x, y, z];
}
```

The sketch shows the petal upright. This example grows along its local X axis. The generator can rotate that axis to face any direction.

| Expression | What it does |
| --- | --- |
| `1.5 * u` | Makes the petal 1.5 units long |
| `sin(πu)` | Starts at zero, reaches one halfway through, then returns to zero |
| `0.5 * span * v` | Places the point across the width |
| `0.4 * u²` | Curves the tip upwards |
| `0.2 * v² * span` | Raises both edges to make a cup |

**Try one position.** Halfway along the centre, `petal(0.5, 0)` returns approximately `[0.75, 0, 0.1]`. At the right edge, `petal(0.5, 1)` returns `[0.75, 0.5, 0.3]`. The edge is 0.2 units higher than the middle. That difference creates the cup.

The [surface sampler](js/engine/botany.js) repeats this calculation across the blade. It uses a golden-ratio sequence with a little random variation to spread samples evenly and avoid obvious rows.

## Arranging petals and bending stems

### Radial symmetry

One full turn is 360 degrees, or 2π radians. For a flower with *n* equally spaced petals, petal *i* faces the angle

$$
\theta_i = \frac{2\pi i}{n}
$$

For six petals that gives 0°, 60°, 120°, 180°, 240° and 300°. To place a point at distance *r* from the centre, use

$$
x=r\cos\theta,\qquad y=r\sin\theta
$$

Cosine gives the horizontal component and sine gives the vertical one. In three dimensions, Florarium maps this local arrangement onto the plane of the blossom. That’s how each orchid on a single stem can face a different direction.

### Bézier curves

A quadratic Bézier curve uses a start point, a control point and an end point. Moving the control point changes the bend while keeping both ends in place.

$$
B(t)=(1-t)^2P_0+2(1-t)tP_1+t^2P_2
$$

At *t* = 0 you’re at the start. At *t* = 1 you’re at the end. Halfway through, the control point contributes half the position and each endpoint contributes a quarter.

Florarium samples the curve to find the centre of a stem. It then places points around that centre in small rings. Changing the ring radius along the curve makes the stem taper. Look for `curve` and `stem` in [botany.js](js/engine/botany.js).

## The mathematics of eleven flowers

The counts below come from the [full-model WebGL gallery](tests/webgl.html). Lines include fine fibres. Garden Studio uses smaller samples to keep multi-plant scenes responsive.

| Generator | Points | Lines | What gives it its shape |
| --- | ---: | ---: | --- |
| [Lily](js/flowers/lily.js) | 373,060 | 22,210 | Two sets of three curved petals, twisting edges and fine filaments |
| [Red spider lily](js/flowers/spider-lily.js) | 302,150 | 19,680 | Narrow recurved blades and independently curved stamens |
| [Rose](js/flowers/rose.js) | 333,206 | 3,992 | Overlapping spiral layers and rolled outer lips |
| [Lotus](js/flowers/lotus.js) | 332,296 | 7,424 | Concentric pointed petals and a seed pod with recessed sockets |
| [Cherry blossom](js/flowers/cherry-blossom.js) | 287,702 | 7,104 | Five split-tip petals per blossom on branching stems |
| [Sunflower](js/flowers/sunflower.js) | 309,706 | 6,404 | Golden-angle disk florets and long yellow rays |
| [Wisteria](js/flowers/wisteria.js) | 329,120 | 5,172 | Hanging clusters that taper towards the bottom |
| [Butterfly pea](js/flowers/butterfly-pea.js) | 305,855 | 5,800 | A folded blue fan, smaller wings and a winding vine |
| [Moth orchid](js/flowers/phalaenopsis.js) | 299,310 | 4,888 | Rounded lateral petals and individually oriented blooms |
| [Cattleya](js/flowers/cattleya.js) | 318,260 | 5,752 | Oscillating folds and a trumpet-shaped lip |
| [Dendrobium](js/flowers/dendrobium.js) | 296,080 | 2,956 | Segmented canes and repeated narrow blossoms |

### Cherry blossom — how the notch appears

These two lines come from the actual `blade` function.

```js
const span = Math.sin(Math.PI * u ** 1.34) ** 0.54;
const notch = 0.134 * u ** 5 * Math.exp(-19 * (v * span) ** 2);
```

The first line shapes the width. The second subtracts a little length near the tip. The factor `u ** 5` is only 0.03125 halfway up the petal, so the base is barely affected. The exponential concentrates the cut near the centre of the blade. Together they produce a split lip.

### Rose — why the centre is tight

The rose has 26 petals. Let *l* be the layer fraction, from 1/26 at the centre to 1 at the outside. The generator uses a base radius and a roll strength of approximately

$$
r=0.018+0.92l,\qquad C=(0.04+0.36l^{1.7})k
$$

Here *k* is a small seeded variation. The exponent makes the curl grow more strongly toward the outside. Sine waves across each lip add folds. The petals also wrap around each other, so the middle reads as a tight spiral.

### Sunflower — where the spirals come from

The sunflower disk contains **987 florets**, a Fibonacci number. The placement uses the golden angle.

$$
\phi=\frac{1+\sqrt{5}}{2},\qquad
\theta_g=\pi(3-\sqrt{5})\approx137.508^\circ
$$

For floret *i*, the generator turns by another golden angle and moves slightly farther from the centre.

```js
const count = 987;
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

for (let i = 0; i < count; i++) {
  const angle = i * goldenAngle;
  const radius = 0.736 * Math.sqrt((i + 0.5) / count);
  const x = radius * Math.cos(angle);
  const y = radius * Math.sin(angle);
  // The full generator builds a tiny floret at this location.
}
```

**Why the square root?** Disk area grows with radius squared. A disk with half the radius contains a quarter of the area. The square root places about a quarter of the florets inside that radius, keeping density even. The repeated angular step produces the visible interlocking spirals.

### Spider lilies and orchids — why orientation matters

A spider lily uses long, strongly curved petals and separate paths for its stamens. The generator calculates the direction of a filament near its tip and uses it to orient the two lobes of the anther.

Orchids use a [local coordinate frame](js/flowers/orchid.js). Each bloom gets its own centre, facing direction, size and roll angle. Its petals, sepals, lip and reproductive column all use that frame. Rotating a bloom moves those structures together.

## Colour, lighting and shimmer

A point stores a colour as three numbers between 0 and 1. For example, `[1, 0, 0]` is red, `[1, 1, 1]` is white and `[1, 0.75, 0.8]` is pale pink.

How can a cloud of points look curved? The generator knows the surface each point came from. It can work out which way that patch faces.

1. Sample the surface a tiny distance along *u* and *v*.
2. Subtract the original position from each nearby position. These two vectors run along the surface.
3. Take their **cross product** to get a perpendicular vector called the normal.
4. Divide by its length to give it unit length. This is called normalization.

$$
N=\frac{T_u\times T_v}{\lVert T_u\times T_v\rVert}
$$

A **dot product** measures how closely the normal aligns with the light direction. A simplified brightness calculation is

$$
I=\max(0,N\cdot L),\qquad C_{final}=C_{base}(A+DI)
$$

*A* gives the surface some ambient light, while *D* controls directional light. Florarium’s [light direction](js/engine/math.js) comes from the vector `[-0.35, 0.55, 0.78]`. Much of this shading is calculated once during generation.

The colour picker uses the stored brightness and colour intensity to preserve pale margins, veins and highlights. Tissue identifiers tell the shader which parts can be recoloured. Small, individually timed movements give the grains their shimmer.

## How the GPU draws the points

### Buffers

A **buffer** is a block of memory. Florarium packs geometry into a JavaScript `Float32Array` and uploads it to a GPU buffer. Adjacent numbers describe adjacent properties of a point.

| Data per standard vertex | 32-bit numbers |
| --- | ---: |
| Mature position, XYZ | 3 |
| Colour, RGB | 3 |
| Shimmer phase | 1 |
| Tissue type and opening delay | 1 |
| Closed-bud position, XYZ | 3 |
| Correction for the unfolding arc, XYZ | 3 |
| Petal shedding order | 1 |
| **Total** | **15** |

Each number uses four bytes. For the lily, 373,060 × 15 × 4 gives **22,383,600 bytes**, or about **21.35 MiB**, for the surface points alone. Animated fibres and the original falling cherry petals use four additional numbers per vertex.

### Shaders

A **shader** is a small program that runs on the GPU. WebGL shaders use GLSL. WebGPU shaders use WGSL.

| Shader | Question it answers in Florarium |
| --- | --- |
| Vertex | Where should this point, line endpoint or corner appear? |
| Fragment | What colour and opacity should this piece of the image contribute? |
| Compute | How should a set of values in GPU memory change? |

Here is a simplified WebGL vertex shader. It assumes the input positions have already been converted into the camera’s drawing coordinates.

```glsl
attribute vec3 position;
attribute vec3 colour;
varying vec3 vColour;

void main() {
    gl_Position = vec4(position, 1.0);
    gl_PointSize = 2.0;
    vColour = colour;
}
```

The matching fragment shader receives the colour. The fourth component of the output is alpha, or opacity. A value of 1 means fully opaque.

```glsl
precision mediump float;
varying vec3 vColour;

void main() {
    gl_FragColor = vec4(vColour, 1.0);
}
```

In [the real GLSL shader](js/engine/shaders.js), **attributes** supply values specific to each vertex, such as its position. **Uniforms** supply values shared across a draw, such as the camera rotation, time and bloom progress. Moving a slider can change a uniform while the original geometry stays in memory.

## Rotation, perspective and Garden Studio

### Turning the flower

A rotation matrix combines coordinates without changing the distances between points. A turn around the vertical Y axis follows

$$
x'=x\cos\theta+z\sin\theta,\qquad
y'=y,\qquad
z'=-x\sin\theta+z\cos\theta
$$

For example, a 90° turn moves `[1, 0, 0]` to approximately `[0, 0, -1]`. Applying the same rotation to every point turns the entire flower.

Florarium converts pointer movement into horizontal and vertical angles. Each frame it moves a fraction of the remaining distance toward the target angle. This easing makes the movement feel smooth. Slow sine waves add a small automatic drift.

### Turning 3D positions into a flat picture

The camera converts a rotated point into a screen position using **perspective projection**. In the single-flower view, the projected coordinates before conversion to pixels are

$$
x_s=\frac{fx}{a(6-z)},\qquad y_s=\frac{f(y+o)}{6-z}
$$

Here *f* controls magnification, *a* is the width-to-height ratio and *o* is the vertical framing offset. The number 6 sets the camera distance in model units.

The denominator explains perspective. Moving a point from *z* = 0 to *z* = 3 halves the denominator. Its projected distance from the camera axis doubles. A **depth buffer** keeps track of which opaque surface is closest at each location, so a front petal hides the one behind it.

### Growing a garden from shared geometry

Duplicate a rose in Garden Studio. Each copy has its own transform, colour, bloom progress and motion. Both can share the same geometry buffer.

```text
                  One rose model
                  /      |      \
             Copy A   Copy B   Copy C
             small    tilted   in bloom
```

The [garden renderer](js/engine/garden-pass.js) uses a 4 × 4 model matrix for each instance.

$$
P_{world}=T R_z R_x R_y S P_{local}
$$

Read the operations from right to left. Scale the point, rotate it around Y, X and Z, then translate it into position. WebGPU can draw multiple copies of a species together. This technique is called **instancing**.

To select a flower, the renderer draws a tiny area around the pointer using a different ID colour for each instance. The depth test helps it identify the visible flower even when several overlap.

## Blooming and morphing

### Opening a bud

Each moving petal grain has a closed position *A* and a mature position *B*. Linear interpolation, often called **lerp**, puts it somewhere between the two.

$$
P(t)=(1-t)A+tB
$$

That path is straight. Florarium adds a correction vector *C* to make the petal move along an arc.

$$
P(t)=(1-t)A+tB+4t(1-t)C
$$

| Progress through the local motion | Strength of the arc correction |
| --- | ---: |
| 0% | 0 |
| 25% | 0.75 |
| 50% | 1 |
| 75% | 0.75 |
| 100% | 0 |

The correction is strongest halfway through and disappears at both ends. Each layer can start at a different time. The shader uses `smoothstep`, whose normalized curve is `3t² − 2t³`, to ease into and out of the movement.

**Try it in Flower Studio.** Pause on the lotus and drag Bloom slowly from 0% to 100%. Watch the outer petals and central structures separately.

### Changing one species into another

During a morph, the renderer temporarily holds both flowers in memory. It pairs source and destination points, interpolates their colours and moves the points through a temporary cloud.

```text
Rose                   Drifting cloud                   Lily
 t = 0                    t ≈ 0.5                       t = 1
```

A seeded direction and a flowing displacement spread each point out. The same `4t(1 − t)` envelope makes the displacement disappear at the endpoints. Each grain has a slightly different start time.

If one model has more grains, extra grains temporarily reuse partners from the smaller model and fade in or out. Lines and fibres fade near the ends so they don’t stretch across the cloud. The renderer releases the outgoing geometry when the transition finishes.

## Wind, springs and airborne particles

There are two meanings of “particle” in Florarium. **Surface grains** make up the plant and move with it. **Simulated particles** have independent positions, velocities and lifetimes. A single simulated petal carries many surface grains.

Open **Physics → Environment → Spring Breeze** in either editor to see the distinction. Advanced physics starts off by default. The original animation remains available when you turn it off.

### Moving through air

Newton’s second law relates force, mass and acceleration.

$$
F=ma,\qquad a=F/m
$$

To turn acceleration into motion, the engine takes small time steps. A basic update looks like this.

```js
velocity += acceleration * dt;
position += velocity * dt;
```

Florarium uses a fixed step of 1/60 second and runs up to six steps per frame. This bounds the work after a stall. The actual velocity update also accounts for air resistance.

$$
v_{new}=\frac{v+\Delta t\left(a+w(d+0.25)\right)}{1+\Delta t\,d}
$$

Here *w* is the local airflow and *d* is drag divided by mass. The denominator damps the velocity. The engine also bounds speed to keep strong forces stable. Pollen has a small upward acceleration. Petals experience downward gravity, flutter and rotation.

### Sharing one wind field

A wind field assigns an airflow vector to every position and instant, written as `W(x, y, z, t)`. Neighbouring grains feel similar currents. Flowers at opposite ends of a garden can move differently.

The direction slider sets the horizontal components using cosine and sine. The [field equations](js/physics/field.js) add height variation, travelling waves and gusts. One wave uses

$$
\sin(1.8z+1.17y-1.26t)
$$

The *y* and *z* terms vary the flow through space. The *t* term moves the wave over time. Raising the positive part of a sine wave to the fourth power creates short gusts separated by calmer intervals.

### Why a stem springs back

The stem behaves like a flexible spring with damping. In one direction, its acceleration follows

$$
a=\omega^2(x_{target}-x)-2\zeta\omega v
$$

The first term pulls the stem toward the wind-driven target. The second resists movement so the oscillation settles. A second spring follows the first with a delay, giving the flower head inertia. The shader increases displacement with distance from the root. Wisteria’s attachment is above the hanging flowers.

These are the project’s artistic tuning values. Compliance controls how far a plant bends. Damping controls how quickly it settles. Relative petal mass affects detached petals.

| Species | Compliance | Damping | Relative petal mass |
| --- | ---: | ---: | ---: |
| Lily | 0.27 | 0.68 | 1.00 |
| Red spider lily | 0.32 | 0.57 | 0.72 |
| Rose | 0.19 | 0.76 | 1.24 |
| Lotus | 0.10 | 0.91 | 1.16 |
| Cherry blossom | 0.24 | 0.56 | 0.56 |
| Sunflower | 0.12 | 0.86 | 0.94 |
| Wisteria | 0.43 | 0.45 | 0.61 |
| Butterfly pea | 0.33 | 0.65 | 0.78 |
| Moth orchid | 0.32 | 0.60 | 1.07 |
| Cattleya | 0.28 | 0.72 | 1.13 |
| Dendrobium | 0.37 | 0.54 | 0.84 |

**Try it in Garden Studio.** Put a lotus and wisteria side by side, choose Petal Storm, then switch to Still Garden. Watch how far each moves and how long each takes to settle.

### Where pollen and petals come from

The generators record pollen sites on structures such as anthers, orchid columns and sunflower disk florets. The simulation follows the plant’s bloom and movement and transforms each site into garden coordinates. Released pollen can then drift away independently.

For petals, the worker saves a sample of each blade’s actual positions and colours. The engine finds the centre of those grains and rotates them together as the petal falls. Its angle advances according to angular velocity, with an extra oscillation for flutter.

- **Decorative** releases a smaller copy while the source stays intact.
- **Natural** hides the corresponding source surface and its attached strokes. Clear particles or return below half bloom to restore it.

### How a mouse or finger applies force

A screen coordinate could correspond to many depths. Florarium projects a ray from the camera through the pointer. Each particle responds according to its distance from the ray, with the force fading smoothly toward the edge of the chosen radius.

| Mode | Effect |
| --- | --- |
| Repel | Push away from the ray |
| Attract | Pull toward the ray |
| Vortex | Swirl around the ray |
| Wind Brush | Add airflow in the direction of the drag |

Choose **Off** or press **Escape** to return to ordinary camera and selection controls.

## WebGPU and performance

WebGPU is a newer browser API for graphics and general-purpose GPU computation. Florarium supports both renderers. Choose one under the **Florarium** wordmark.

| Feature | WebGL | WebGPU |
| --- | --- | --- |
| Shader language | GLSL | WGSL |
| Airborne physics | JavaScript on the CPU | Compute shader on the GPU |
| Point drawing | WebGL point primitives | Instanced camera-facing quads |
| Ultra pollen limit | 1,100 | 6,000 |
| Ultra petal limit | 36 | 96 |

### What a compute shader does

JavaScript schedules births and recycles expired slots. Each active particle has an 80-byte record containing position, velocity, age, lifetime, colour, opacity, mass, drag, size, seed, angle, spin, type and birth delay.

The [WGSL compute shader](js/physics/gpu.js) updates active records in groups of 128. For 6,000 active particles, the engine schedules 47 groups. Extra invocations check the count and return immediately.

```text
JavaScript schedules births and updates plant springs
                       ↓
GPU compute updates particles in storage buffers
                       ↓
GPU projects the plant and draws the scene
                       ↓
Airborne grains draw using the updated particle records
```

The particle positions stay on the GPU during ordinary playback. The [WebGL fallback](js/physics/cpu.js) uses smaller typed arrays, integrates particles in JavaScript and sends their visible grains to the GPU for drawing.

### What the benchmark tells you

At 60 frames per second, the time available for each frame is about **16.67 milliseconds**. If both renderers finish within that interval, the browser’s refresh schedule can make their FPS readings look almost identical.

In the recorded Apple M5 test at 1280 × 720, the Ultra workload produced these results.

| Backend | Active pollen | Active petals | FPS |
| --- | ---: | ---: | ---: |
| WebGL | 1,098 | 34 | 59.93 |
| WebGPU | 2,774 | 95 | 59.99 |

WebGPU sustained more active particles at about the same observed frame cadence. The test measures the whole application’s frame interval. It cannot tell us how many milliseconds a particular GPU shader took.

**Auto quality** watches frame times, particle load, display resolution and plant count. It waits for sustained changes before changing quality. This avoids rapidly switching levels when one frame runs slowly.

See [the complete measurements](BENCHMARKS.md) or run the [physics checks](tests/physics.html) from a local server.

## Wallpapers and shared gardens

Suppose you’re viewing the scene at 1280 × 720 and choose a 3840 × 2160 wallpaper. The renderer projects the original geometry again at the requested resolution. That’s 8,294,400 output pixels.

The [preview renderer](js/engine/preview.js) divides large outputs into overlapping tiles. The overlap keeps grains near tile edges visible. Each tile uses the same camera, time, bloom and particle arrangement.

```text
┌──────────────┬──────────────┐
│ Top left     │ Top right    │
├──────────────┼──────────────┤
│ Bottom left  │ Bottom right │
└──────────────┴──────────────┘
```

[Wallpaper Studio](js/wallpaper.js) opens with a private copy of the current simulation. Playing the preview advances that copy. Export freezes the pose, joins the tiles and applies background and lighting effects across the assembled image. Closing the studio returns you to the original scene.

**A share link saves a recipe. A wallpaper saves a frame.** A [shared composition](js/compositions.js) includes the plant settings, transforms, physics parameters and seed. Exactly where a pollen grain ends up also depends on elapsed time and your gestures. Use a wallpaper when you want to preserve that particular moment.

## Where to start reading the code

Follow one flower through the project. The cherry blossom is a good first choice because you can see how a few lines of maths produce a recognizable feature.

| Step | Open | Look for |
| --- | --- | --- |
| 1 | [index.html](index.html) and [main.js](js/main.js) | The canvas, flower selection and frame loop |
| 2 | [math.js](js/engine/math.js) | Vectors, seeded randomness, interpolation and rotation |
| 3 | [cherry-blossom.js](js/flowers/cherry-blossom.js) | How `blade` defines a petal and `blossom` arranges five copies |
| 4 | [botany.js](js/engine/botany.js) | How `surface` samples and shades points |
| 5 | [geometry.js](js/engine/geometry.js) and [generate-worker.js](js/generate-worker.js) | How each grain is packed and transferred |
| 6 | [renderer.js](js/engine/renderer.js) and [shaders.js](js/engine/shaders.js) | WebGL buffers, unfolding and projection |
| 7 | [webgpu.js](js/engine/webgpu.js) and [wgsl.js](js/engine/wgsl.js) | Compute projection and instanced drawing |
| 8 | [simulation.js](js/physics/simulation.js) and [field.js](js/physics/field.js) | Particle lifetimes, shared wind and spring motion |
| 9 | [gpu.js](js/physics/gpu.js) and [cpu.js](js/physics/cpu.js) | Two implementations of the same particle equations |

For a learning sequence, start with sine, cosine and vectors. Move on to parametric surfaces and Bézier curves, then matrices, projection and shaders. Once you understand how a stationary petal reaches the screen, the animation and physics code will be much easier to follow.

[Back to contents](#contents) · [Running Florarium locally](README.md#run-locally)

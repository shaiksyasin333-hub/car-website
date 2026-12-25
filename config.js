/* ==========================================================================
   VELTRIX — Site Configuration
   All section heights, chapter ranges, frame counts, paths, callout
   positions, and lineup data live here for easy tuning.
   ========================================================================== */

window.VELTRIX_CONFIG = {
  brand: {
    name: 'VELTRIX',
    year: 2026,
    tagline: 'Electric grand tourers built for the dark.',
  },

  /* Preloader & Frame Loading */
  preload: {
    initialHeroCount: 40, // Load frames 1..40 before revealing the page
    concurrency: 6,       // Parallel background image requests
    mobileBreakpoint: 768 // Use -mobile frame sets below this viewport width
  },

  /* Scroll-scrubbed Canvas Sequences */
  sequences: {
    hero: {
      frameCount: 574,
      desktopPath: 'assets/frames/hero/frame_',
      mobilePath: 'assets/frames/hero-mobile/frame_',
      ext: '.webp',
      pad: 4,
      scrollHeightVh: 600,
      lerp: 0.15,
      fadeOutStart: 0.95, // Last 5% fades canvas smoothly to solid --asphalt
      maxSpeedKmh: 118,
      maxDistanceKm: 4.2,
      // Static frames shown when prefers-reduced-motion is active (0..1)
      reducedMotionStops: [0, 0.35, 0.65, 1],
    },
    dismantle: {
      frameCount: 192,
      desktopPath: 'assets/frames/dismantle/frame_',
      mobilePath: 'assets/frames/dismantle-mobile/frame_',
      ext: '.webp',
      pad: 4,
      scrollHeightVh: 350,
      lerp: 0.15,
      // Static frames shown when prefers-reduced-motion is active (0..1)
      reducedMotionStops: [0, 1],
    },
  },

  /* Hero Story Chapters (progress ranges 0.0 -> 1.0)
     fadeInEnd / fadeOutStart control crisp reveal & exit inside each range. */
  heroChapters: [
    {
      id: 'chapter-1',
      indexLabel: '01/04',
      start: 0.00,
      end: 0.12,
      persistAtStart: true, // Visible immediately at scroll progress 0
    },
    {
      id: 'chapter-2',
      indexLabel: '02/04',
      start: 0.22,
      end: 0.40,
    },
    {
      id: 'chapter-3',
      indexLabel: '03/04',
      start: 0.50,
      end: 0.68,
    },
    {
      id: 'chapter-4',
      indexLabel: '04/04',
      start: 0.80,
      end: 1.00,
      persistAtEnd: true,
    },
  ],

  /* Dismantle Callouts
     dot: percentage (0..100) within the source 16:9 frame image, so dots stay
          pinned to the exact car component across aspect ratios.
     label: percentage (0..100) anchor of the text block inside the stage.
     align: 'left' or 'right' text alignment relative to label.x.
     revealStart / revealEnd: scroll progress range inside dismantle section. */
  dismantleCallouts: [
    {
      id: 'body',
      key: 'BODY',
      text: 'Carbon composite monocoque',
      dot: { x: 47, y: 13 },
      label: { x: 5, y: 23 },
      align: 'left',
      revealStart: 0.70,
      revealEnd: 0.78,
    },
    {
      id: 'battery',
      key: 'BATTERY',
      text: '110 kWh structural pack',
      dot: { x: 66, y: 69 },
      label: { x: 60, y: 85 },
      align: 'left',
      revealStart: 0.76,
      revealEnd: 0.84,
    },
    {
      id: 'drive',
      key: 'DRIVE',
      text: 'Dual axial-flux motors, 680 kW',
      dot: { x: 71, y: 62 },
      label: { x: 85, y: 26 },
      align: 'left',
      revealStart: 0.82,
      revealEnd: 0.90,
    },
    {
      id: 'light',
      key: 'LIGHT',
      text: 'Single-line LED signature',
      dot: { x: 24, y: 68 },
      label: { x: 5, y: 84 },
      align: 'left',
      revealStart: 0.88,
      revealEnd: 0.96,
    },
  ],

  /* Lineup Section (Section 04)
     image: currently uses the first dismantle frame as placeholder because
     image generation returned HTTP 503 (no capacity). When your 5 side-profile
     16:9 WebP studio shots are ready, place them in assets/cars/ and swap each
     image path to the commented target path below (with closedFocus ~ '82% 62%'). */
  lineup: {
    defaultModelId: 'gt-e',
    hoverDebounceMs: 80,
    floorLinePercent: 72,
    models: [
      {
        id: 'gt-e',
        number: '01',
        name: 'GT-E',
        tagline: 'The grand tourer.',
        image: 'assets/cars/gt-e.webp',
        alt: 'VELTRIX GT-E burnt orange electric grand tourer coupe in side profile',
        closedFocus: '82% 62%',
        specs: [
          { label: 'RANGE', value: '640 KM' },
          { label: '0–100 KM/H', value: '3.1 S' },
          { label: 'POWER', value: '680 KW' },
        ],
        swatches: [
          { name: 'Ignition Orange', hex: '#C44714' },
          { name: 'Obsidian Matte', hex: '#1B1D21' },
          { name: 'Graphite Slate', hex: '#3A3E45' },
          { name: 'Bone White', hex: '#EDEAE4' },
        ],
      },
      {
        id: 's',
        number: '02',
        name: 'S',
        tagline: 'Four doors, no compromise.',
        image: 'assets/cars/s.webp',
        alt: 'VELTRIX S satin bone white four-door electric sport sedan in side profile',
        closedFocus: '82% 60%',
        specs: [
          { label: 'RANGE', value: '600 KM' },
          { label: '0–100 KM/H', value: '3.6 S' },
          { label: 'POWER', value: '520 KW' },
        ],
        swatches: [
          { name: 'Satin Bone', hex: '#EDEAE4' },
          { name: 'Ash Silver', hex: '#8E939A' },
          { name: 'Nocturne Black', hex: '#121418' },
          { name: 'Midnight Blue', hex: '#16243A' },
        ],
      },
      {
        id: 'x',
        number: '03',
        name: 'X',
        tagline: 'Higher, never heavier.',
        image: 'assets/frames/dismantle/frame_0001.webp', // target: assets/cars/x.webp
        alt: 'VELTRIX X placeholder — electric coupe SUV',
        closedFocus: '62% 52%', // target side-profile focus: '82% 58%'
        specs: [
          { label: 'RANGE', value: '560 KM' },
          { label: '0–100 KM/H', value: '4.2 S' },
          { label: 'POWER', value: '480 KW' },
        ],
        swatches: [
          { name: 'Midnight Blue', hex: '#16243A' },
          { name: 'Carbon Graphite', hex: '#2B2F36' },
          { name: 'Tundra Bone', hex: '#D9D5CD' },
          { name: 'Burnt Copper', hex: '#8F3A1E' },
        ],
      },
      {
        id: 'r',
        number: '04',
        name: 'R',
        tagline: 'Built for the track.',
        image: 'assets/cars/r.webp',
        alt: 'VELTRIX R satin black electric track coupe with fixed rear wing in side profile',
        closedFocus: '82% 62%',
        specs: [
          { label: 'RANGE', value: '420 KM' },
          { label: '0–100 KM/H', value: '2.4 S' },
          { label: 'POWER', value: '900 KW' },
        ],
        swatches: [
          { name: 'Stealth Black', hex: '#111215' },
          { name: 'Taillight Red', hex: '#E1251B' },
          { name: 'Raw Titanium', hex: '#636870' },
          { name: 'Track Bone', hex: '#E4E0D8' },
        ],
      },
      {
        id: 'one',
        number: '05',
        name: 'ONE',
        tagline: 'The future, early.',
        image: 'assets/frames/dismantle/frame_0001.webp', // target: assets/cars/one.webp
        alt: 'VELTRIX ONE placeholder — liquid silver concept hypercar',
        closedFocus: '70% 50%', // target side-profile focus: '84% 64%'
        specs: [
          { label: 'RANGE', value: 'CONCEPT' },
          { label: '0–100 KM/H', value: '—' },
          { label: 'POWER', value: 'STUDY' },
        ],
        swatches: [
          { name: 'Liquid Silver', hex: '#B9BFC7' },
          { name: 'Mercury Dark', hex: '#4C515A' },
          { name: 'Xenon Tint', hex: '#CFE3FF' },
          { name: 'Deep Asphalt', hex: '#14161A' },
        ],
      },
    ],
  },

  /* Custom Cursor ("The Headlight") */
  cursor: {
    lerp: 0.18,
    flashDurationMs: 120,
  },

  /* Fixed Film Grain */
  grain: {
    tileSize: 160,
    opacity: 0.035, // 3-4% subtle film texture
    fps: 8,         // Random shift rate (~8x per second)
  },
};

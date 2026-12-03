import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/**
 * Design §6 check 8, second half: the rehearsal at projector resolutions.
 *
 * The keyboard walkthrough in `lecture.spec.ts` runs at 1920×1080 because that is what a laptop
 * driving a projector usually reports. **The projector usually does not.** A hall fitted before
 * about 2015 is XGA, 1024×768, and a WXGA panel is 1280×800; the laptop scales to it and the
 * slide the room sees is not the slide the author saw. These three sizes are the ones a
 * university lecture theatre actually presents at.
 *
 * What this file can check: that nothing overflows horizontally at any of them, that the base
 * type stays at 24 px, and — the part that was previously only a claim about a palette — that
 * the contrast of the text *as rendered* meets NFR-5's 7:1. `palette.ts` asserts the tokens;
 * this asserts what the browser actually painted, which is a different statement and the one the
 * room experiences.
 *
 * What it cannot check, and what is left for the author: a lit room, a dusty lens, a projector
 * whose gamma has drifted, and whether the person in the back row can read it. Screenshots are
 * written to `test-results/projector/` so that judgement has something to be made against.
 */

/**
 * Every part of a playground split across steps, each in its longest state as measured over all of
 * its knobs' values (D96): F6 with both merges, and on frame 2008 with the merge; F7 at fifty
 * classes; X1 at the release pairs that carry Xu's pool, two explanations, and the longest lines
 * of provenance. F3 at λ = 2 shifted to the corner, where its readout notes are longest, and with τ at
 * 0.95, where both of its status lines show. E3, E4 and E7 at k = 12 (E4 and E7 also at their own
 * knob's largest, mode `none` and m = 10, which is the pool each grows to), the state where the
 * ranked list shows every row and the readouts' notes list the most matched ground truths. E13 at
 * d = 5 under MultiMPO and X2 at m = 70 are not split, but carry the same longest-state fit and
 * clip checks as the parts above. T1 at rank 80, where the numbers are widest, is not split
 * either. T2's second part at w < 1 and w = 1 is, since its readouts differ: distance and bound
 * show below 1, the limit and the mean at 1, and `every` at w = 1 widens the neighbour list to
 * "the other five" on every row of the first part.
 */
const PARTS_LONGEST = [
  'm00/1', 'm00/2',
  'm01/2?F6.mp=1&F6.mo=1', 'm01/3?F6.img=2008&F6.mp=1',
  'm01/5?F7.C=50&F7.k=50', 'm01/6?F7.C=50&F7.k=50',
  'm01/8?X1.r=xu-2017&X1.vs=sgb-v1', 'm01/9?X1.r=sgb-v1&X1.vs=sgb-v2', 'm01/10?X1.r=xu-2017&X1.vs=sgb-v2',
  'm02/2?F3.lambda=2&F3.dx=120&F3.dy=100', 'm02/3?F3.lambda=2&F3.tau=0.95&F3.dx=120&F3.dy=100',
  'm03/2?E1.cs=1&E1.co=1&E1.p=1&E1.bs=1&E1.bo=1', 'm03/3?E1.cs=1&E1.co=1&E1.p=1&E1.bs=1&E1.bo=1',
  'm03/3?E1.bs=1',  'm03/5?E10.pr=predcls', 'm03/6?E10.pr=sgdet&E10.voc=vg150', 'm03/6?E10.pr=sgcls&E10.voc=vg150',
  // The first parts at a dropped row: their longest line, "dropped by the constraint" (D106).
  'm04/2?E3.k=12&E3.row=2', 'm04/3?E3.k=12',
  'm04/5?E4.mode=graph&E4.k=12&E4.row=2', 'm04/6?E4.mode=none&E4.k=12',
  'm04/9?E7.m=1&E7.k=12&E7.row=2', 'm04/10?E7.m=10&E7.k=12',
  'm04/13?E13.multi=1&E13.d=5', 'm04/15?X2.m=70',
  'm05/2?T1.frame=80',
  'm05/4?T2.w=0.95&T2.t=40', 'm05/4?T2.w=1&T2.t=40', 'm05/4?T2.graph=every&T2.w=1&T2.t=5',
  'm05/5?T2.w=0.95&T2.t=40', 'm05/5?T2.w=1&T2.t=40', 'm05/5?T2.graph=every&T2.w=1&T2.t=5',
];

type Triplet = [string, string, string];

interface TraditionalRecording {
  frames: {
    image_id: string;
    detections: { object_id: number; label: string }[];
    relations: { subject_id: number; object_id: number; predicate: string }[];
  }[];
}

interface VlmRecording {
  frames: {
    image_id: string;
    draft: Triplet[];
    summary: Triplet[];
    experts: { index: number; revision: Triplet[]; analysis_zh: string }[];
  }[];
}

/** One of M0's two recorded artefacts, read as the build reads it, from `data_link/demos/m0/`. */
function recording<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(`../../data_link/demos/m0/${name}`, import.meta.url), 'utf-8')) as T;
}

const DT_RECORDED = recording<TraditionalRecording>('traditional.json');
const DV_RECORDED = recording<VlmRecording>('indvissgg.json');

/** Every item of `items` that ties for the largest `score`. */
function longest<T>(items: readonly T[], score: (item: T) => number): T[] {
  const top = Math.max(...items.map(score));
  return items.filter((item) => score(item) === top);
}

/** D-T's distinct class-level triplets of one frame, as `logic.ts` names them for churn. */
function classTriplets(frame: TraditionalRecording['frames'][number]): Set<string> {
  const label = new Map(frame.detections.map((d) => [d.object_id, d.label]));
  return new Set(frame.relations.map((r) =>
    JSON.stringify([label.get(r.subject_id), r.predicate, label.get(r.object_id)])));
}

/** A demo step in one state: its route and query, and whether D-V's whole prompt is opened on it. */
interface DemoState {
  where: string;
  open?: boolean;
}

/**
 * M0's nine demo parts (routes m00/6 to m00/14), each in its longest state, chosen from the
 * recordings rather than listed by hand, so a new recording moves the states with it.
 *
 * Every state of every part was measured at the three panel sizes in both locales (Task 11 of the
 * M0 demos, VERIFICATION §31), and these rules pick the states with the least room in 繁體中文 at
 * 1024×768. D-T's first three parts at the frames with the most detections: the first part's legend
 * and the second part's grid are longest there, and the third part measured the same at every frame.
 * D-T's fourth part at the frame whose list of kept, added and removed triplets is longest (92 s, 25
 * rows). D-V's first part with its prompt closed and opened, the second at the longest draft, the
 * third at the expert whose Chinese analysis is longest and at the experts that deleted the most,
 * the fourth at the longest summary, and the fifth in its one state.
 */
const DEMO_LONGEST: DemoState[] = (() => {
  const mostDetected = longest(DT_RECORDED.frames, (f) => f.detections.length).map((f) => f.image_id);
  const sets = DT_RECORDED.frames.map(classTriplets);
  const longestChange = longest(DT_RECORDED.frames.map((f, i) => ({
    id: f.image_id,
    rows: sets[i]!.size + (i === 0 ? 0 : [...sets[i - 1]!].filter((k) => !sets[i]!.has(k)).length),
  })), (f) => f.rows).map((f) => f.id);
  const experts = DV_RECORDED.frames.flatMap((f) => f.experts.map((e) => {
    const kept = new Set(e.revision.map((t) => JSON.stringify(t)));
    return {
      query: `DV.frame=${f.image_id}&DV.expert=${e.index}`,
      analysis: e.analysis_zh.length,
      deleted: new Set(f.draft.map((t) => JSON.stringify(t)).filter((k) => !kept.has(k))).size,
    };
  }));
  const expertStates = [
    ...longest(experts, (e) => e.analysis), ...longest(experts, (e) => e.deleted),
  ].map((e) => e.query);
  return [
    ...[6, 7, 8].flatMap((step) => mostDetected.map((id) => ({ where: `m00/${step}?DT.frame=${id}` }))),
    ...longestChange.map((id) => ({ where: `m00/9?DT.frame=${id}` })),
    { where: 'm00/10' },
    { where: 'm00/10', open: true },
    ...longest(DV_RECORDED.frames, (f) => f.draft.length).map((f) => ({ where: `m00/11?DV.frame=${f.image_id}` })),
    ...[...new Set(expertStates)].map((query) => ({ where: `m00/12?${query}` })),
    ...longest(DV_RECORDED.frames, (f) => f.summary.length).map((f) => ({ where: `m00/13?DV.frame=${f.image_id}` })),
    { where: 'm00/14' },
  ];
})();

/** A demo state as a failure names it. */
const stateName = (state: DemoState) => `${state.where}${state.open ? ' (prompt open)' : ''}`;

/** Open a demo step in `state`, with the webfonts decoded, since a fallback face breaks lines elsewhere. */
async function openDemo(page: Page, state: DemoState) {
  await page.goto(`/lecture/m/${state.where}`);
  await expect(page.getByTestId('demo-frame'), stateName(state)).toBeVisible();
  if (state.open) {
    await page.getByTestId('dv-prompt-whole').locator('summary').click();
    await expect(page.getByTestId('dv-prompt-text'), stateName(state)).toBeVisible();
  }
  await page.evaluate(() => document.fonts.ready);
}

const SIZES = [
  { name: 'xga-1024x768', width: 1024, height: 768 },
  { name: 'wxga-1280x800', width: 1280, height: 800 },
  { name: 'fhd-1920x1080', width: 1920, height: 1080 },
] as const;

interface Painted {
  text: string;
  color: string;
  ratio: number;
  px: number;
}

interface Reading {
  rows: Painted[];
  /** Text-bearing elements whose colour could not be resolved. Must be empty. */
  skipped: string[];
}

/**
 * WCAG 2.1 against the colours the browser computed, measured inside the page.
 *
 * Written as a real function passed to `evaluate`, not as a string. The first draft passed the
 * source as a string, which Playwright evaluates as an expression: it returned the function
 * itself, serialised to `undefined`, and three tests failed with what looked like a contrast
 * problem in the application. The finding was in the instrument.
 */
async function painted(page: Page, selector: string): Promise<Reading> {
  return page.evaluate((sel) => {
    // Resolved by painting the colour, and a failure to resolve is detectable.
    //
    // Two starting values, not one. This primed `fillStyle` with `'#000'` and assigned the
    // candidate over it; canvas leaves `fillStyle` untouched when the assignment is invalid, so
    // an unresolvable colour came back as pure black -- which against a light slide is the
    // highest contrast obtainable, i.e. the reading that most certainly passes. The regex this
    // replaced failed loudly by returning null; its replacement failed silently by returning a
    // pass. Priming with two different colours and requiring them to agree makes the failure
    // visible again, and anything unresolvable goes to `skipped`.
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const ctx = probe.getContext('2d', { willReadFrequently: true })!;
    const paintOnce = (value: string, prime: string): [number, number, number, number] => {
      ctx.fillStyle = prime;
      ctx.fillStyle = value;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return [d[0]!, d[1]!, d[2]!, d[3]! / 255];
    };
    const parse = (value: string): [number, number, number, number] | null => {
      if (!value) return null;
      const a = paintOnce(value, '#000000');
      const b = paintOnce(value, '#ffffff');
      return a.every((n, i) => n === b[i]) ? a : null;
    };

    const channel = (v: number) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const lum = ([r, g, b]: [number, number, number, number]) =>
      0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

    /** Source-over, so a translucent ink is scored as the colour the eye receives. */
    const over = (
      fg: [number, number, number, number],
      bg: [number, number, number, number],
    ): [number, number, number, number] => [
      fg[0] * fg[3] + bg[0] * (1 - fg[3]),
      fg[1] * fg[3] + bg[1] * (1 - fg[3]),
      fg[2] * fg[3] + bg[2] * (1 - fg[3]),
      1,
    ];

    // The nearest ancestors that paint, composited. Alpha used to be read and then discarded:
    // an ink at 12% opacity scored as though it were opaque, which is the one case where the
    // painted result and the declared colour differ most.
    const backdrop = (el: Element): [number, number, number, number] => {
      const stack: [number, number, number, number][] = [];
      for (let node: Element | null = el; node; node = node.parentElement) {
        const rgba = parse(getComputedStyle(node).backgroundColor);
        if (rgba && rgba[3] > 0) {
          stack.push(rgba);
          if (rgba[3] === 1) break;
        }
      }
      let out: [number, number, number, number] = [255, 255, 255, 1];
      for (let i = stack.length - 1; i >= 0; i -= 1) out = over(stack[i]!, out);
      return out;
    };

    const rendered = (el: Element) => {
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || st.display === 'none' || Number(st.opacity) === 0) {
        return false;
      }
      const box = (el as HTMLElement).getBoundingClientRect();
      return box.width >= 1 && box.height >= 1;
    };

    const out: Painted[] = [];
    const skipped: string[] = [];
    const root = document.querySelector(sel);
    if (!root) return { rows: out, skipped: [`no element matches ${sel}`] };

    // Every descendant, not a list of tag names. The list was `h1,h2,h3,p,li,span,td,th`, and an
    // element outside it was neither measured nor reported -- 178 of them on the mathematics
    // step, including the four contract headings. A tag allowlist is a silent skip that the
    // `skipped` report cannot see, which is the defect this whole function was rewritten to
    // remove and which it kept in a second form.
    for (const el of root.querySelectorAll('*')) {
      // KaTeX renders a MathML copy of every formula for assistive technology and hides it from
      // paint. It is the same text twice, and it is not what the room sees.
      if (el.closest('.katex-mathml')) continue;
      const own = [...el.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? '')
        .join('')
        .trim();
      if (!own) continue;
      if (!rendered(el)) continue;

      const style = getComputedStyle(el);
      const fg = parse(style.color);
      if (!fg) {
        skipped.push(`${own.slice(0, 40)} :: ${style.color}`);
        continue;
      }
      const bg = backdrop(el);
      const ink = over(fg, bg);
      const [hi, lo] = lum(ink) >= lum(bg) ? [lum(ink), lum(bg)] : [lum(bg), lum(ink)];
      out.push({
        text: own.slice(0, 40),
        color: style.color,
        ratio: Number(((hi + 0.05) / (lo + 0.05)).toFixed(2)),
        px: Number.parseFloat(style.fontSize),
      });
    }
    return { rows: out, skipped };
  }, selector);
}

/**
 * Text inside `selector` that an ancestor hiding its overflow has cut out of sight.
 *
 * `painted` asks whether a word is rendered and legible; it does not ask whether anyone can see
 * it, and a word below the edge of an `overflow: hidden` box is rendered, legible and invisible.
 * That is how X1's sources and its explanations passed the contrast walk while sitting under the
 * clip of the playground frame at every panel size (D93, review finding 1). Scrolling the step
 * cannot reach such a word; scrolling can reach a word that merely runs past the panel, which is
 * the separate, accepted overflow of D71.
 */
async function clipped(page: Page, selector: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return [`no element matches ${sel}`];
    const out: string[] = [];
    for (const el of root.querySelectorAll('*')) {
      // A label drawn on a picture is part of the picture, and the picture is the one thing the
      // M0 design lets a short panel clip (§4.2). Every word outside a picture is judged.
      if (el.closest('svg')) continue;
      const own = [...el.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? '')
        .join('')
        .trim();
      if (!own) continue;
      const box = el.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) continue;
      for (let a = el.parentElement; a && a !== root.parentElement; a = a.parentElement) {
        const st = getComputedStyle(a);
        if (!/hidden|clip/.test(`${st.overflowX} ${st.overflowY}`)) continue;
        const clip = a.getBoundingClientRect();
        if (box.top < clip.top - 1 || box.bottom > clip.bottom + 1 ||
            box.left < clip.left - 1 || box.right > clip.right + 1) {
          out.push(`${own.slice(0, 40)} :: ${Math.round(box.bottom - clip.bottom)} px below its clip`);
          break;
        }
      }
    }
    return out;
  }, selector);
}

/**
 * WCAG 1.4.11 for the marks of a chart: every filled or stroked SVG shape against the backdrop it
 * is drawn on, at 3:1. F7's measured bars were `slate-400` on `slate-50`, about 2.5:1 by the
 * review's arithmetic, and nothing measured graphics at all.
 */
async function graphics(page: Page, selector: string): Promise<{ mark: string; ratio: number }[]> {
  return page.evaluate((sel) => {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const ctx = probe.getContext('2d', { willReadFrequently: true })!;
    const paintOnce = (value: string, prime: string) => {
      ctx.fillStyle = prime;
      ctx.fillStyle = value;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data];
    };
    const parse = (value: string) => {
      if (!value || value === 'none') return null;
      const a = paintOnce(value, '#000000');
      const b = paintOnce(value, '#ffffff');
      return a.every((n, i) => n === b[i]) && a[3]! > 0 ? a : null;
    };
    const channel = (v: number) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const lum = (c: number[]) => 0.2126 * channel(c[0]!) + 0.7152 * channel(c[1]!) + 0.0722 * channel(c[2]!);
    const backdrop = (el: Element) => {
      for (let n: Element | null = el; n; n = n.parentElement) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if (c && c[3] === 255) return c;
      }
      return [255, 255, 255, 255];
    };
    const out: { mark: string; ratio: number }[] = [];
    const root = document.querySelector(sel);
    if (!root) return [{ mark: `no element matches ${sel}`, ratio: 0 }];
    for (const el of root.querySelectorAll('rect, path, circle, line, polygon, polyline')) {
      const st = getComputedStyle(el);
      const bg = backdrop(el);
      for (const [kind, value] of [['fill', st.fill], ['stroke', st.stroke]] as const) {
        const c = parse(value);
        if (!c) continue;
        const [hi, lo] = lum(c) >= lum(bg) ? [lum(c), lum(bg)] : [lum(bg), lum(c)];
        out.push({ mark: `${el.tagName} ${kind} ${value}`, ratio: Number(((hi + 0.05) / (lo + 0.05)).toFixed(2)) });
      }
    }
    return out;
  }, selector);
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    body: document.body.scrollWidth - document.body.clientWidth,
  }));
  expect(overflow.doc, 'the document scrolls sideways').toBeLessThanOrEqual(0);
  expect(overflow.body, 'the body scrolls sideways').toBeLessThanOrEqual(0);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sgs:v1:lang', '"zh-TW"'));
});

for (const size of SIZES) {
  test.describe(`at ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('the lecture fits the panel without scrolling sideways', async ({ page }) => {
      // M04 carries the heaviest mathematics in the corpus, so it is the widest content there is.
      for (const step of [0, 1, 4, 7]) {
        await page.goto(`/lecture/m/m04/${step}`);
        await expect(page.getByTestId('lecture-root')).toBeVisible();
        await noHorizontalOverflow(page);
      }
    });

    test('no formula is cut off by the edge of the panel', async ({ page }) => {
      // Check 8 found three of M04's equations running off an XGA panel, unseen because the
      // laptop driving the projector reports 1920x1080. `fitMath.ts` shrinks a display block to
      // fit; this asserts the result across every module that carries mathematics.
      const clipped: { module: string; step: number; over: number }[] = [];
      for (const moduleId of ['m02', 'm03', 'm04', 'm05', 'm06', 'm11']) {
        await page.goto(`/lecture/m/${moduleId}/0`);
        const total = Number((await page.getByTestId('position').innerText()).split('/')[1]!.trim());
        for (let step = 0; step < total; step += 1) {
          await page.goto(`/lecture/m/${moduleId}/${step}`);
          await expect(page.getByTestId('lecture-root')).toBeVisible();
          // The inner element's own content width against the block's box — the quantity
          // `fitMath.overflowOf` uses, and deliberately the same one. Two other readings were
          // tried: the inner bounding rectangle, which a scrolling block clamps to zero, and
          // the block's own scrollWidth, which halves a centred overflow. Both let this
          // assertion pass against a formula that was visibly cut off.
          const over = await page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>('.katex-display')]
              .map((block) => {
                const inner = block.querySelector('.katex');
                return inner ? (inner as HTMLElement).scrollWidth - block.clientWidth : 0;
              })
              .filter((n) => n > 1),
          );
          for (const n of over) clipped.push({ module: moduleId, step, over: n });
        }
      }
      expect(clipped, `formulas running past the panel: ${JSON.stringify(clipped)}`).toEqual([]);
    });

    test('the position and the clock stay on screen on a slide that is too long', async ({
      page,
    }) => {
      // M00's math step is the longest slide in the corpus: 1030 px past the bottom of an XGA
      // panel. The step scrolls inside the shell; the page does not, so the two things that say
      // where the lecture is do not scroll away with it.
      //
      // Index 3, not 2. The three playground steps added to M0 renumbered the deck, and this
      // test kept the old number. Measured at XGA, M0's seven steps overflow the panel by
      // 0, 146, 1030, 0, 0, 0 and 0 px: index 2 was the slide the 1030 above refers to, and
      // index 1 F1, whose visual is clipped at 46vh. The assertion passed at index 1 too, which
      // is the problem with leaving it there -- an assertion about a slide too long to fit, made
      // against one that nearly does. F1 in two parts moved the math step to index 3 (D96).
      await page.goto('/lecture/m/m00/3');
      await expect(page.getByTestId('lecture-root')).toBeVisible();

      const pageScroll = await page.evaluate(
        () => document.documentElement.scrollHeight - document.documentElement.clientHeight,
      );
      expect(pageScroll, 'the whole page scrolls, taking the header with it').toBeLessThanOrEqual(4);

      await page.getByTestId('step').evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await expect(page.getByTestId('position')).toBeInViewport();
    });

    test('the base type stays at 24 px whatever the panel is', async ({ page }) => {
      await page.goto('/lecture/m/m00/0');
      await expect(page.getByTestId('lecture-root')).toHaveCSS('font-size', '24px');
    });

    test('every painted word meets NFR-5 on the contrast the browser computed', async ({ page }) => {
      // Index 3 is the mathematics this was written against; the rest are the playground steps,
      // whose readouts, notices and status lines are a second palette on the same deck, drawn
      // from Tailwind's scale rather than from `palette.ts`. Before the playgrounds landed this
      // test visited index 1 and that was the mathematics; each renumbering moved it. M1's three
      // playgrounds joined the walk on 2026-09-26, and every part of a split one since (D96).
      //
      // A floor per step, measured rather than guessed: the walk reads 203 rows on the
      // mathematics step, 17 and 23 on F1's parts, 24 on F2 and 17 on F8, 18 and 15 on F6's, 27
      // and 20 on F7's, and 34, 18 and 19 on X1's, at every panel size (2026-09-26, D96); and 26 and 16 on
      // F3's (2026-09-27, D97); 25 and 19 on E1's and 10 and 22 on E10's (2026-09-27, D98); and
      // 12 and 82 on E3's, 11 and 85 on E4's, 12 and 83 on E7's, 32 on E13's and 19 on X2's
      // (2026-09-28, D106). And 27 on T1's and 41 and 22 on T2's two parts (2026-09-29, D111).
      // And on M0's nine demo parts at their default frame, 61, 70, 48 and 79 on D-T's and 54, 42,
      // 21, 53 and 138 on D-V's (2026-09-30, VERIFICATION §31).
      // `toBeGreaterThan(3)` was kept here after the oklch finding with a comment explaining why it had failed to catch it,
      // which is a floor known to be inadequate left in place. These are set below the
      // measured counts so ordinary content edits do not trip them, and far enough above zero
      // that a walk collapsing to a handful of rows is reported rather than passed.
      const pages: { module: string; step: number; floor: number }[] = [
        { module: 'm00', step: 3, floor: 150 },
        { module: 'm00', step: 1, floor: 12 },
        { module: 'm00', step: 2, floor: 17 },
        { module: 'm00', step: 4, floor: 18 },
        { module: 'm00', step: 5, floor: 12 },
        { module: 'm00', step: 6, floor: 48 },
        { module: 'm00', step: 7, floor: 56 },
        { module: 'm00', step: 8, floor: 38 },
        { module: 'm00', step: 9, floor: 63 },
        { module: 'm00', step: 10, floor: 43 },
        { module: 'm00', step: 11, floor: 33 },
        { module: 'm00', step: 12, floor: 16 },
        { module: 'm00', step: 13, floor: 42 },
        { module: 'm00', step: 14, floor: 110 },
        { module: 'm01', step: 2, floor: 13 },
        { module: 'm01', step: 3, floor: 11 },
        { module: 'm01', step: 5, floor: 20 },
        { module: 'm01', step: 6, floor: 15 },
        { module: 'm01', step: 8, floor: 25 },
        { module: 'm01', step: 9, floor: 13 },
        { module: 'm01', step: 10, floor: 14 },
        { module: 'm02', step: 2, floor: 19 },
        { module: 'm02', step: 3, floor: 12 },
        { module: 'm03', step: 2, floor: 19 },
        { module: 'm03', step: 3, floor: 14 },
        { module: 'm03', step: 5, floor: 7 },
        { module: 'm03', step: 6, floor: 16 },
        { module: 'm04', step: 2, floor: 9 },
        { module: 'm04', step: 3, floor: 70 },
        { module: 'm04', step: 5, floor: 8 },
        { module: 'm04', step: 6, floor: 72 },
        { module: 'm04', step: 9, floor: 9 },
        { module: 'm04', step: 10, floor: 70 },
        { module: 'm04', step: 13, floor: 25 },
        { module: 'm04', step: 15, floor: 14 },
        { module: 'm05', step: 2, floor: 21 },
        { module: 'm05', step: 4, floor: 32 },
        { module: 'm05', step: 5, floor: 17 },
      ];
      for (const { module, step, floor } of pages) {
        await page.goto(`/lecture/m/${module}/${step}`);
        await expect(page.getByTestId('lecture-root')).toBeVisible();

        const { rows, skipped } = await painted(page, '[data-testid="lecture-root"]');

        // Nothing unread, before anything read is judged. The floor used to be
        // `toBeGreaterThan(3)`, which 7 surviving rows cleared while 13 were being dropped for a
        // colour syntax the parser did not know -- a green test over a quarter of the slide.
        // An instrument that cannot say what it failed to look at cannot be trusted to say the
        // rest passed.
        expect(
          skipped,
          `${module}/${step}: ${skipped.length} text elements whose colour could not be read: ` +
            `${JSON.stringify(skipped, null, 2)}`,
        ).toEqual([]);
        expect(
          rows.length,
          `${module}/${step}: ${rows.length} rows measured, fewer than the ${floor} this step ` +
            `carries -- the walk is not reaching the slide`,
        ).toBeGreaterThanOrEqual(floor);
        const failures = rows.filter((row) => row.ratio < 7);
        expect(
          failures,
          `${module}/${step}, below 7:1 as painted: ${JSON.stringify(failures, null, 2)}`,
        ).toEqual([]);
      }
    });

    test('no word on a slide falls below the deck’s 18 px floor', async ({ page }) => {
      // Spec §4.2 puts the lecture shell at >= 24 px base. Two separate defects lived under
      // that: Tailwind's `text-sm`/`text-base` are rem against the 16 px document root rather
      // than em against `lecture-root`, which rendered the playgrounds' readout labels at 14 px;
      // and the four SRS §11.2 contract headings were `text-xs`, 12 px, on every mathematics
      // step in the corpus. The first was caught by an earlier version of this test. The second
      // was not, because that version scoped itself to `[data-testid="playground-frame"]` -- a
      // floor test that cannot see the element that breaks the floor.
      //
      // So: the whole slide, every descendant. KaTeX's internals are excluded because the
      // mathematics is sized by KaTeX and then scaled by `fitMath.ts`, which is a different
      // mechanism with its own test above; its struts and spacers carry 1 px text that is not
      // read by anyone.
      for (const [module, step] of [
        // Index 6 was the L1 lab until M0's nine demo steps took indices 6 to 14; the lab is 15.
        ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((s) => ['m00', s] as const),
        ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((s) => ['m01', s] as const),
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((s) => ['m02', s] as const),
        ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => ['m03', s] as const),
        ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map((s) => ['m04', s] as const),
        ...[2, 4, 5].map((s) => ['m05', s] as const),
      ]) {
        await page.goto(`/lecture/m/${module}/${step}`);
        await expect(page.getByTestId('lecture-root')).toBeVisible();

        const small = await page.evaluate(() => {
          const root = document.querySelector('[data-testid="lecture-root"]')!;
          const out: { text: string; px: number }[] = [];
          for (const el of root.querySelectorAll('*')) {
            if (el.closest('.katex') || el.closest('.katex-mathml')) continue;
            const own = [...el.childNodes]
              .filter((n) => n.nodeType === Node.TEXT_NODE)
              .map((n) => n.textContent ?? '')
              .join('')
              .trim();
            if (!own) continue;
            const st = getComputedStyle(el);
            if (st.visibility === 'hidden' || st.display === 'none' || Number(st.opacity) === 0) {
              continue;
            }
            const box = (el as HTMLElement).getBoundingClientRect();
            if (box.width < 1 || box.height < 1) continue;
            const px = Number.parseFloat(st.fontSize);
            if (px < 18) out.push({ text: own.slice(0, 30), px });
          }
          return out;
        });

        expect(
          small,
          `${module} step ${step}: text below the deck's 18 px floor: ${JSON.stringify(small)}`,
        ).toEqual([]);
      }
    });

    test('a playground step fits the panel, with its controls reachable', async ({ page }) => {
      // D71 accepted 25 of the then 92 slides overflowing an XGA panel (the corpus is 103 now;
      // the playground steps are not in that denominator). Controls above the visual is the rule
      // that keeps a playground off that list: the picture may be clipped, the knobs may not.
      for (const where of [
        'm00/1', 'm00/2', 'm00/4', 'm00/5',
        'm01/2', 'm01/3', 'm01/5', 'm01/6', 'm01/8', 'm01/9', 'm01/10',
        'm02/2', 'm02/3', 'm03/2', 'm03/3', 'm03/5', 'm03/6',
        'm04/2', 'm04/3', 'm04/5', 'm04/6', 'm04/9', 'm04/10', 'm04/13', 'm04/15',
        'm05/2', 'm05/4', 'm05/5',
      ]) {
        await page.goto(`/lecture/m/${where}`);
        const controls = page.getByTestId('playground-controls');
        await expect(controls, where).toBeInViewport();
        const box = await controls.boundingBox();
        const height = page.viewportSize()?.height ?? 0;
        expect(box, `${where}: controls have a box`).not.toBeNull();
        expect(box!.y + box!.height, `${where}: controls end below the panel`).toBeLessThanOrEqual(height);
      }
    });

    test('no word of a playground is clipped out of reach', async ({ page }) => {
      // Each at its longest configuration: F6 with both merges, whose sums wrap its readouts, F7
      // with the overlay and its legend, X1 with the comparison that carries two explanations. F6
      // was measured here in its default state only, which is the one state where its status line
      // cleared the clip (D95). The step may scroll past the panel (D71); what
      // it may not do is hide a word inside the frame where no scroll reaches it. M0's three are
      // here too: F1's candidate count and ratio sat under the clip at every panel size from
      // the day it landed, and nothing measured it (D93).
      for (const where of [...PARTS_LONGEST, 'm00/4', 'm00/5']) {
        await page.goto(`/lecture/m/${where}`);
        await expect(page.getByTestId('playground-frame')).toBeVisible();
        expect(await clipped(page, '[data-testid="playground-frame"]'), where).toEqual([]);
      }
    });

    test('F1, F3, E3, E4 and E7 show their photographs, whole and on the screen', async ({ page }) => {
      // The overlay's children are all absolutely positioned, so the box around it has no width
      // of its own; in a row at 1024 px and wider it was given none, and the photograph F1 opens
      // on rendered 0×0 on every projector from the day it landed. Its step "fit" because the
      // picture was missing (D96). F3 draws its own overlay over the same kind of photograph,
      // so it is held to the same measure. E3, E4 and E7's first part draws `PairPhoto` through
      // the same `PhotoMarks`, and spec §6 names none of the nine playgrounds this check predates
      // as exempt from it.
      for (const [where, picture] of [
        ['m00/1', 'playground-frame'], ['m02/2', 'playground-frame'],
        ['m03/2', 'playground-frame'], ['m03/5', 'playground-frame'],
        ['m04/2', 'e3-pair'], ['m04/5', 'e4-pair'], ['m04/9', 'e7-pair'],
      ] as const) {
        await page.goto(`/lecture/m/${where}`);
        const image = page.getByTestId(picture).locator('img');
        await expect(image, where).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const box = await image.boundingBox();
        expect(box, `${where}: the photograph has no box`).not.toBeNull();
        expect(box!.width, `${where}: the photograph has no width`).toBeGreaterThan(200);
        expect(box!.height, `${where}: the photograph has no height`).toBeGreaterThan(150);
        const height = page.viewportSize()?.height ?? 0;
        expect(box!.y + box!.height, `${where}: the photograph runs below the panel`).toBeLessThanOrEqual(height);
      }
    });

    test('E10 names its boxes without hiding them', async ({ page }) => {
      // Badges at each box's top-left corner covered the glove's whole box and three quarters of
      // the wrench's at 1024 × 768 (D100's review). No badge may cover more than half of any box,
      // no two badges may overlap, and each lies on the photograph.
      type Rect = { x: number; y: number; w: number; h: number };
      const shared = (a: Rect, b: Rect) =>
        Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
        * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
      for (const where of ['m03/5?E10.pr=predcls', 'm03/5?E10.pr=sgcls']) {
        await page.goto(`/lecture/m/${where}`);
        await expect(page.getByTestId('e10-badge-1')).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const { picture, boxes, badges } = await page.evaluate(() => {
          const rect = (e: Element) => {
            const r = e.getBoundingClientRect();
            return { id: e.getAttribute('data-testid'), x: r.x, y: r.y, w: r.width, h: r.height };
          };
          const root = document.querySelector('[data-testid="e10-picture"]')!;
          return {
            picture: rect(root.querySelector('img')!),
            boxes: [...root.querySelectorAll('rect[data-testid^="e10-box-"]:not([data-testid$="-halo"])')].map(rect),
            badges: [...root.querySelectorAll('[data-testid^="e10-badge-"]')].map(rect),
          };
        });
        expect(boxes, where).toHaveLength(6);
        expect(badges, where).toHaveLength(6);
        const faults: string[] = [];
        for (const g of badges) {
          for (const b of boxes) {
            const part = shared(g, b) / (b.w * b.h);
            if (part > 0.5) faults.push(`${g.id} covers ${Math.round(part * 100)}% of ${b.id}`);
          }
          for (const h of badges) {
            if (h.id! < g.id! && shared(g, h) > 0) faults.push(`${g.id} overlaps ${h.id}`);
          }
          const inside = g.x >= picture.x - 0.5 && g.y >= picture.y - 0.5
            && g.x + g.w <= picture.x + picture.w + 0.5 && g.y + g.h <= picture.y + picture.h + 0.5;
          if (!inside) faults.push(`${g.id} leaves the photograph`);
        }
        expect(faults, where).toEqual([]);
      }
    });

    test("E10's columns stay where they are when the chosen protocol changes", async ({ page }) => {
      // Only the chosen row carries ► and its weight, so the name column could take the width of
      // whichever protocol is chosen and move the two columns after it (D100's review; D102).
      for (const voc of ['slice', 'vg150']) {
        const edges: Record<string, number[]> = {};
        for (const p of ['predcls', 'sgcls', 'sgdet']) {
          await page.goto(`/lecture/m/m03/6?E10.pr=${p}&E10.voc=${voc}`);
          await expect(page.getByTestId('e10-counts')).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          edges[p] = await page.getByTestId('e10-row-predcls').evaluate((row) =>
            [...row.children].map((cell) => Math.round(cell.getBoundingClientRect().left * 10) / 10));
          // Every row holds the sign's place; the chosen row alone shows it.
          const shown = await page.getByTestId('e10-counts').evaluate((table) =>
            [...table.querySelectorAll('tbody th > span')].map((s) => getComputedStyle(s).visibility));
          expect(shown, `${voc}, ${p} chosen: the sign shows in its own row only`)
            .toEqual(['predcls', 'sgcls', 'sgdet'].map((q) => (q === p ? 'visible' : 'hidden')));
        }
        expect(edges.sgcls, `${voc}: SGCls chosen against PredCls chosen`).toEqual(edges.predcls);
        expect(edges.sgdet, `${voc}: SGDet chosen against PredCls chosen`).toEqual(edges.predcls);
      }
    });

    test('F3, E1, E10, E3, E4 and E7 draw their marks on their photographs, not beside them', async ({ page }) => {
      // The overlay is laid over the photograph, and its viewBox is the frame's own 640 × 480, so
      // it lands on the objects only if it has the photograph's box exactly. It first took the
      // box of its stretched column instead, and `meet` scaling centred the marks 96.5 px below
      // the objects they outline at 1024 × 768 in F3's Δx = 18 state, 122 px in its longest, with
      // every readout still correct. E3, E4 and E7 draw through the same `PhotoMarks` on their
      // first part, `PairPhoto`'s two boxes rather than F3's one or E1's and E10's whole frame.
      for (const [where, picture] of [
        ['m02/2?F3.dx=18', 'f3-picture'], ['m03/2?E1.bs=1', 'e1-picture'], ['m03/5', 'e10-picture'],
        ['m04/2', 'e3-pair'], ['m04/5', 'e4-pair'], ['m04/9', 'e7-pair'],
      ] as const) {
        await page.goto(`/lecture/m/${where}`);
        const image = page.getByTestId(picture).locator('img');
        const overlay = page.getByTestId(picture).locator('svg');
        await expect(image, where).toBeVisible();
        const [a, b] = [await image.boundingBox(), await overlay.boundingBox()];
        expect(a && b, `${where}: the photograph or its overlay has no box`).toBeTruthy();
        for (const k of ['x', 'y', 'width', 'height'] as const) {
          expect(Math.abs(a![k] - b![k]), `${where}: overlay ${k} is ${b![k]}, photograph ${a![k]}`).toBeLessThanOrEqual(1);
        }
      }
    });

    test('E1\'s first part and E10\'s second fit the panel in English too', async ({ page }) => {
      // English is not held to the panel in general. At 1024 x 768 E1's first part ran 43 px past
      // it (D98) and E10's second 71 px, 15 px before its inclusion's condition was added; both were
      // brought inside it (D100), so a regression is caught here.
      await page.addInitScript(() => localStorage.setItem('sgs:v1:lang', '"en"'));
      for (const where of [
        'm03/2?E1.cs=1&E1.co=1&E1.p=1&E1.bs=1&E1.bo=1', 'm03/6?E10.pr=sgdet&E10.voc=vg150',
        'm03/6?E10.pr=sgcls&E10.voc=vg150',
      ]) {
        await page.goto(`/lecture/m/${where}`);
        await expect(page.getByTestId('playground-frame')).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const past = await page.getByTestId('step').evaluate((el) => el.scrollHeight - el.clientHeight);
        expect(past, `${where} runs ${past} px past the panel in English`).toBeLessThanOrEqual(0);
      }
    });

    test('every part of a split playground fits the panel in its longest state', async ({ page }) => {
      // The split exists for this (D96): at 1024x768 a step shows 561 px, and F1, F6, F7 and X1
      // each ran past it by 334 to 619 px in some state of their knobs. Measured after the
      // webfonts decode, as VERIFICATION §17's table was, since a fallback face sets different
      // line breaks. English is not held to it; its header wraps and the step is 517 px there.
      for (const where of PARTS_LONGEST) {
        await page.goto(`/lecture/m/${where}`);
        await expect(page.getByTestId('playground-frame')).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const past = await page.getByTestId('step').evaluate((el) => el.scrollHeight - el.clientHeight);
        expect(past, `${where} runs ${past} px past the panel`).toBeLessThanOrEqual(0);
      }
    });

    test('every demo part fits the panel in its longest state', async ({ page }) => {
      // D-T in four parts and D-V in five, each on its own step, as D96 splits a playground. Measured
      // after the webfonts decode, as the playgrounds' parts are. English is not held to it, as for
      // the playgrounds: its header wraps, and at 1024×768 D-T's fourth part and D-V's fourth and
      // fifth ran 25, 37 and 43 px past the panel there (2026-09-30, VERIFICATION §31).
      for (const state of DEMO_LONGEST) {
        await openDemo(page, state);
        const past = await page.getByTestId('step').evaluate((el) => el.scrollHeight - el.clientHeight);
        expect(past, `${stateName(state)} runs ${past} px past the panel`).toBeLessThanOrEqual(0);
        await noHorizontalOverflow(page);
      }
    });

    test('no word of a demo is clipped out of reach', async ({ page }) => {
      // `DemoFrame` never clips (D93), and D-V's whole prompt scrolls inside its own box, which a
      // reader can reach; this holds both to it in every longest state.
      for (const state of DEMO_LONGEST) {
        await openDemo(page, state);
        expect(await clipped(page, '[data-testid="demo-frame"]'), stateName(state)).toEqual([]);
      }
    });

    test("D-T's first part shows its frame whole and draws its marks on it", async ({ page }) => {
      // The measure F1 and F3 are held to (D96, D97), at every frame of the clip: the photograph
      // whole on the panel, the overlay on the photograph's box, and every detection's box on the
      // photograph. The number of boxes comes from the recording, so a frame drawing none fails.
      for (const frame of DT_RECORDED.frames) {
        const where = `m00/6?DT.frame=${frame.image_id}`;
        await page.goto(`/lecture/m/${where}`);
        await expect(page.getByTestId('dt-photo').locator('img'), where).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const { picture, overlay, marks } = await page.getByTestId('dt-photo').evaluate((root) => {
          const rect = (e: Element) => {
            const r = e.getBoundingClientRect();
            return { id: e.getAttribute('data-testid') ?? '', x: r.x, y: r.y, w: r.width, h: r.height };
          };
          return {
            picture: rect(root.querySelector('img')!),
            overlay: rect(root.querySelector('svg')!),
            marks: [...root.querySelectorAll('rect[data-testid^="dt-det-"]:not([data-testid$="-halo"])')].map(rect),
          };
        });
        const panel = page.viewportSize()!;
        expect(picture.w, `${where}: the photograph has no width`).toBeGreaterThan(200);
        expect(picture.h, `${where}: the photograph has no height`).toBeGreaterThan(150);
        expect(
          picture.x >= 0 && picture.y >= 0 && picture.x + picture.w <= panel.width && picture.y + picture.h <= panel.height,
          `${where}: the photograph at ${JSON.stringify(picture)} leaves the panel`,
        ).toBe(true);
        for (const k of ['x', 'y', 'w', 'h'] as const) {
          expect(Math.abs(overlay[k] - picture[k]), `${where}: overlay ${k} is ${overlay[k]}, photograph ${picture[k]}`)
            .toBeLessThanOrEqual(1);
        }
        expect(marks, where).toHaveLength(frame.detections.length);
        const off = marks.filter((m) => m.x < picture.x - 0.5 || m.y < picture.y - 0.5
          || m.x + m.w > picture.x + picture.w + 0.5 || m.y + m.h > picture.y + picture.h + 0.5);
        expect(off.map((m) => m.id), `${where}: boxes drawn off the photograph`).toEqual([]);
      }
    });

    test("D-T's first part names its boxes without hiding them", async ({ page }) => {
      // E10's measure (D100) at every frame of the clip, with the one exception D116 records. No two
      // badges overlap and none covers more than half of any box. Each lies on the photograph, or,
      // only for a box whose top is within one badge height of the frame's top, in the band above
      // the photograph (`dt-photo-band`'s top padding, one badge tall) and within its width.
      type Rect = { id: string; x: number; y: number; w: number; h: number };
      const shared = (a: Rect, b: Rect) =>
        Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
        * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
      for (const frame of DT_RECORDED.frames) {
        const where = `m00/6?DT.frame=${frame.image_id}`;
        await page.goto(`/lecture/m/${where}`);
        await expect(page.getByTestId('dt-photo').locator('img'), where).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const { band, picture, boxes, badges } = await page.getByTestId('dt-photo-band').evaluate((root) => {
          const rect = (e: Element) => {
            const r = e.getBoundingClientRect();
            return { id: e.getAttribute('data-testid') ?? '', x: r.x, y: r.y, w: r.width, h: r.height };
          };
          return {
            band: rect(root),
            picture: rect(root.querySelector('[data-testid="dt-photo"] img')!),
            boxes: [...root.querySelectorAll('rect[data-testid^="dt-det-"]:not([data-testid$="-halo"])')].map(rect),
            badges: [...root.querySelectorAll('[data-testid^="dt-badge-"]')].map(rect),
          };
        });
        expect(boxes, where).toHaveLength(frame.detections.length);
        expect(badges, where).toHaveLength(frame.detections.length);
        const faults: string[] = [];
        for (const g of badges) {
          for (const b of boxes) {
            const part = shared(g, b) / (b.w * b.h);
            if (part > 0.5) faults.push(`${g.id} covers ${Math.round(part * 100)}% of ${b.id}`);
          }
          for (const h of badges) {
            if (h.id < g.id && shared(g, h) > 0) faults.push(`${g.id} overlaps ${h.id}`);
          }
          const own = boxes.find((b) => b.id === g.id.replace('dt-badge-', 'dt-det-'));
          if (!own) {
            faults.push(`${g.id} names no box`);
            continue;
          }
          const banded = own.y - picture.y <= g.h + 0.5;
          const top = banded ? band.y : picture.y;
          const inside = g.x >= picture.x - 0.5 && g.x + g.w <= picture.x + picture.w + 0.5
            && g.y >= top - 0.5 && g.y + g.h <= picture.y + picture.h + 0.5;
          if (!inside) faults.push(`${g.id} leaves the photograph${banded ? ' and the band above it' : ''}`);
        }
        expect(faults, where).toEqual([]);
      }
    });

    for (const [name, where] of [["D-T's first part", 'm00/6'], ["D-V's first part", 'm00/10']] as const) {
      test(`${name} shows the clip whole`, async ({ page }) => {
        // The clip and its ten ticks, which are the part's knob, whole on the panel.
        await page.goto(`/lecture/m/${where}`);
        const clip = page.getByTestId('demo-clip');
        await expect(clip, where).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const panel = page.viewportSize()!;
        const box = await clip.boundingBox();
        expect(box, `${where}: the clip has no box`).not.toBeNull();
        expect(box!.width, `${where}: the clip has no width`).toBeGreaterThan(200);
        expect(box!.height, `${where}: the clip has no height`).toBeGreaterThan(100);
        expect(
          box!.x >= 0 && box!.y >= 0 && box!.x + box!.width <= panel.width && box!.y + box!.height <= panel.height,
          `${where}: the clip at ${JSON.stringify(box)} leaves the panel`,
        ).toBe(true);
        const ticks = await page.locator('[data-testid^="demo-tick-"]').evaluateAll((els) =>
          els.map((e) => ({ id: e.getAttribute('data-testid'), bottom: e.getBoundingClientRect().bottom })));
        expect(ticks, where).toHaveLength(DT_RECORDED.frames.length);
        expect(ticks.filter((t) => t.bottom > panel.height), `${where}: ticks below the panel`).toEqual([]);
      });
    }

    test("Figure 6's rules run unbroken under the descenders", async ({ page }) => {
      // D-T's fourth part and D-V's third and fifth underline an added triplet with a solid rule and
      // a removed one with a dotted rule, 2 px below the baseline (`demos/marks.ts`). Under the
      // browser's default `text-decoration-skip-ink: auto` the rule breaks at every g, p and y, and a
      // dotted rule broken there reads as neither kind. The screenshots are for the author's eye.
      for (const [where, shot] of [
        ['m00/9?DT.frame=m0-demo-092', 'dt4-092'],
        ['m00/12?DV.frame=m0-demo-098&DV.expert=1', 'dv3-098-e1'],
        ['m00/14', 'dv5'],
      ] as const) {
        await page.goto(`/lecture/m/${where}`);
        await expect(page.getByTestId('demo-frame'), where).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const rules = await page.getByTestId('demo-frame').evaluate((root) =>
          [...root.querySelectorAll(
            '[data-change="added"], [data-change="removed"], li[data-testid^="dv-deleted-"], li[data-testid^="dv-added-"]',
          )].map((el) => {
            const st = getComputedStyle(el);
            return { text: (el.textContent ?? '').slice(0, 30), line: st.textDecorationLine, skip: st.textDecorationSkipInk };
          }));
        expect(rules.length, `${where}: no triplet is marked`).toBeGreaterThan(0);
        expect(rules.filter((r) => r.line !== 'underline' || r.skip !== 'none'), where).toEqual([]);
        await page.screenshot({ path: `test-results/projector/${size.name}-${shot}.png` });
      }
    });

    test('every mark of an M1 playground chart meets 3:1', async ({ page }) => {
      // F7's second part, where the measured bars stand beside the model's.
      await page.goto('/lecture/m/m01/6');
      await expect(page.getByTestId('f7-bars')).toBeVisible();
      const marks = await graphics(page, '[data-testid="playground-frame"]');
      expect(marks.length, 'the chart drew no marks').toBeGreaterThan(0);
      expect(marks.filter((m) => m.ratio < 3)).toEqual([]);
    });

    test('capture the slide for the author to judge against a real room', async ({ page }) => {
      await page.goto('/lecture/m/m04/1');
      await expect(page.getByTestId('lecture-root')).toBeVisible();
      await page.screenshot({
        path: `test-results/projector/${size.name}-lecture.png`,
        fullPage: false,
      });

      await page.goto('/lecture/notes');
      await page.screenshot({ path: `test-results/projector/${size.name}-notes.png` });
    });
  });
}

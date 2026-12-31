import type { Driver } from 'driver.js'
import { formatLength, formatSize, type Unit } from '../domain/inches'
import { prefersReducedMotion } from './hooks'

let running: Driver | undefined
/** Goes up when a tour starts or ends, so one that was still loading knows it is no longer wanted. */
let latest = 0

/**
 * Six stops on the sample rack, using the real buttons and the real answer.
 * The code for it loads only when someone asks for the tour. False when it could not load.
 */
export async function startTour(unit: Unit): Promise<boolean> {
  const mine = ++latest
  running?.destroy()
  let driver
  try {
    ;[{ driver }] = await Promise.all([import('driver.js'), import('driver.js/dist/driver.css')])
  } catch {
    return mine !== latest
  }
  if (mine !== latest) return true
  const still = prefersReducedMotion()
  const tour = driver({
    animate: !still,
    smoothScroll: !still,
    overlayColor: '#0b141b',
    overlayOpacity: 0.72,
    stagePadding: 8,
    stageRadius: 2,
    popoverClass: 'tour',
    showProgress: true,
    progressText: '{{current}} of {{total}}',
    nextBtnText: 'Next',
    prevBtnText: 'Back',
    doneBtnText: 'Try it myself',
    steps: [
      {
        element: '.finder-form .request',
        popover: {
          title: 'The part you need',
          description: `We want to cut a ${formatSize(180_000, 80_000, unit)} ${unit} plate from ${formatLength(3175, unit)} ${unit} aluminum. The pieces in this sample are made up.`,
          side: 'right',
          align: 'start',
        },
      },
      {
        element: '.result-head',
        // The next steps talk about this answer, so it has to stay.
        disableActiveInteraction: true,
        popover: {
          title: 'Where to look first',
          description: 'All five pieces were checked. The one in A1 fits, but it is a big sheet to cut up for a small plate.',
          side: 'bottom',
          align: 'start',
        },
      },
      {
        element: '[data-testid="turn-offer"]',
        popover: {
          title: 'It spotted something better',
          description: 'A smaller piece works if the part is turned. Press the button below and watch the drawing.',
          side: 'bottom',
          align: 'start',
          nextBtnText: 'Turn the part',
          onNextClick: () => {
            document.querySelector<HTMLButtonElement>('[data-testid="turn-offer"] button')?.click()
            // The offer goes away once it is taken, so move on to the drawing straight away.
            window.setTimeout(() => tour.moveNext(), 60)
          },
        },
      },
      {
        element: '.sheet-drawing',
        popover: {
          title: 'Same part, smaller piece',
          description: 'Turned 90°, it fits the piece in B2 and uses 72% of it. The big sheet stays whole for a bigger job.',
          side: 'right',
          align: 'center',
          // Going back would point at an offer that is no longer there.
          showButtons: ['next', 'close'],
        },
      },
      {
        element: 'section.list-panel',
        popover: {
          title: 'Every "no" has a reason',
          description: `Wrong thickness, wrong material, or too small, and by how much. One of these misses by only ${formatLength(1000, unit)} ${unit}.`,
          side: 'top',
          align: 'center',
        },
      },
      {
        element: '.result-actions',
        popover: {
          title: 'Cut it, then log it',
          description: 'Print a setup sheet for the machine. After the cut, mark the piece as used and save what is left. It checks size only, so measure before you cut.',
          side: 'bottom',
          align: 'end',
        },
      },
    ],
    onDestroyed: () => {
      running = undefined
      // The tour leaves focus nowhere. If nothing else took it, put it back on the button that started it.
      window.setTimeout(() => {
        // Without scrolling, because the last step points at buttons further down.
        if (document.activeElement === document.body) document.getElementById('guided-tour')?.focus({ preventScroll: true })
      }, 0)
    },
  })
  running = tour
  // The sample needs a moment to open when the tour starts from the front page.
  for (let tries = 0; tries < 40 && mine === latest && !document.querySelector('[data-testid="turn-offer"]'); tries++) {
    await new Promise((done) => window.setTimeout(done, 50))
  }
  if (mine === latest) tour.drive()
  return true
}

/** Leaving the page or the sample ends the tour. */
export const endTour = () => {
  latest += 1
  running?.destroy()
}


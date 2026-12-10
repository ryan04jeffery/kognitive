/**
 * Colour tokens stored in the database ("violet", "sky", …) mapped to literal Tailwind classes.
 * Literal strings are required so Tailwind's compiler can see every class.
 *
 * `solid` carries white text (initials), so it uses the 700 step: at least 4.5:1 for every hue.
 * `soft` and `gradient` have explicit dark-mode variants.
 */
export const swatches: Record<string, { solid: string; soft: string; gradient: string }> = {
  rose: {
    solid: 'bg-rose-700 text-white',
    soft: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
    gradient:
      'from-rose-100 via-rose-50 to-orange-50 text-rose-500 dark:from-rose-500/25 dark:via-rose-500/10 dark:to-orange-500/10 dark:text-rose-300',
  },
  orange: {
    solid: 'bg-orange-700 text-white',
    soft: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30',
    gradient:
      'from-orange-100 via-amber-50 to-yellow-50 text-orange-500 dark:from-orange-500/25 dark:via-amber-500/10 dark:to-yellow-500/10 dark:text-orange-300',
  },
  amber: {
    solid: 'bg-amber-700 text-white',
    soft: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
    gradient:
      'from-amber-100 via-yellow-50 to-lime-50 text-amber-600 dark:from-amber-500/25 dark:via-yellow-500/10 dark:to-lime-500/10 dark:text-amber-300',
  },
  lime: {
    solid: 'bg-lime-700 text-white',
    soft: 'bg-lime-50 text-lime-800 ring-lime-200 dark:bg-lime-500/15 dark:text-lime-300 dark:ring-lime-500/30',
    gradient:
      'from-lime-100 via-lime-50 to-emerald-50 text-lime-600 dark:from-lime-500/25 dark:via-lime-500/10 dark:to-emerald-500/10 dark:text-lime-300',
  },
  emerald: {
    solid: 'bg-emerald-700 text-white',
    soft: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
    gradient:
      'from-emerald-100 via-emerald-50 to-teal-50 text-emerald-600 dark:from-emerald-500/25 dark:via-emerald-500/10 dark:to-teal-500/10 dark:text-emerald-300',
  },
  teal: {
    solid: 'bg-teal-700 text-white',
    soft: 'bg-teal-50 text-teal-700 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30',
    gradient:
      'from-teal-100 via-cyan-50 to-sky-50 text-teal-600 dark:from-teal-500/25 dark:via-cyan-500/10 dark:to-sky-500/10 dark:text-teal-300',
  },
  sky: {
    solid: 'bg-sky-700 text-white',
    soft: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30',
    gradient:
      'from-sky-100 via-sky-50 to-indigo-50 text-sky-600 dark:from-sky-500/25 dark:via-sky-500/10 dark:to-indigo-500/10 dark:text-sky-300',
  },
  indigo: {
    solid: 'bg-indigo-700 text-white',
    soft: 'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30',
    gradient:
      'from-indigo-100 via-indigo-50 to-violet-50 text-indigo-600 dark:from-indigo-500/25 dark:via-indigo-500/10 dark:to-violet-500/10 dark:text-indigo-300',
  },
  violet: {
    solid: 'bg-violet-700 text-white',
    soft: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30',
    gradient:
      'from-violet-100 via-violet-50 to-fuchsia-50 text-violet-600 dark:from-violet-500/25 dark:via-violet-500/10 dark:to-fuchsia-500/10 dark:text-violet-300',
  },
  fuchsia: {
    solid: 'bg-fuchsia-700 text-white',
    soft: 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:ring-fuchsia-500/30',
    gradient:
      'from-fuchsia-100 via-pink-50 to-rose-50 text-fuchsia-600 dark:from-fuchsia-500/25 dark:via-pink-500/10 dark:to-rose-500/10 dark:text-fuchsia-300',
  },
}

export const swatch = (color: string) => swatches[color] ?? swatches.indigo!

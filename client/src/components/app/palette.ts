/**
 * Colour tokens stored in the database ("violet", "sky", …) mapped to literal Tailwind classes.
 * Literal strings are required so Tailwind's compiler can see every class.
 */
export const swatches: Record<string, { solid: string; soft: string; gradient: string }> = {
  rose: {
    solid: 'bg-rose-500 text-white',
    soft: 'bg-rose-50 text-rose-700 ring-rose-200',
    gradient: 'from-rose-100 via-rose-50 to-orange-50 text-rose-500',
  },
  orange: {
    solid: 'bg-orange-500 text-white',
    soft: 'bg-orange-50 text-orange-700 ring-orange-200',
    gradient: 'from-orange-100 via-amber-50 to-yellow-50 text-orange-500',
  },
  amber: {
    solid: 'bg-amber-500 text-white',
    soft: 'bg-amber-50 text-amber-800 ring-amber-200',
    gradient: 'from-amber-100 via-yellow-50 to-lime-50 text-amber-600',
  },
  lime: {
    solid: 'bg-lime-600 text-white',
    soft: 'bg-lime-50 text-lime-800 ring-lime-200',
    gradient: 'from-lime-100 via-lime-50 to-emerald-50 text-lime-600',
  },
  emerald: {
    solid: 'bg-emerald-600 text-white',
    soft: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    gradient: 'from-emerald-100 via-emerald-50 to-teal-50 text-emerald-600',
  },
  teal: {
    solid: 'bg-teal-600 text-white',
    soft: 'bg-teal-50 text-teal-700 ring-teal-200',
    gradient: 'from-teal-100 via-cyan-50 to-sky-50 text-teal-600',
  },
  sky: {
    solid: 'bg-sky-600 text-white',
    soft: 'bg-sky-50 text-sky-700 ring-sky-200',
    gradient: 'from-sky-100 via-sky-50 to-indigo-50 text-sky-600',
  },
  indigo: {
    solid: 'bg-indigo-600 text-white',
    soft: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    gradient: 'from-indigo-100 via-indigo-50 to-violet-50 text-indigo-600',
  },
  violet: {
    solid: 'bg-violet-600 text-white',
    soft: 'bg-violet-50 text-violet-700 ring-violet-200',
    gradient: 'from-violet-100 via-violet-50 to-fuchsia-50 text-violet-600',
  },
  fuchsia: {
    solid: 'bg-fuchsia-600 text-white',
    soft: 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200',
    gradient: 'from-fuchsia-100 via-pink-50 to-rose-50 text-fuchsia-600',
  },
}

export const swatch = (color: string) => swatches[color] ?? swatches.indigo!

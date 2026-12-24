import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const merge = extendTailwindMerge({ extend: { classGroups: { 'font-weight': ['font-display', 'font-figure'] } } });
export const cn = (...inputs: ClassValue[]) => merge(clsx(inputs));

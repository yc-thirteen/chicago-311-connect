import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teach tailwind-merge the Fix311 tokens (src/styles.css). Without this it reads `text-caption`
// as a color, and `cn("text-caption", "text-ink")` silently drops the font size.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["display", "title-1", "title-2", "body", "body-strong", "caption", "data-xl", "data"] }],
      rounded: [{ rounded: ["sheet", "card", "tile", "input", "button", "chip"] }],
      shadow: [{ shadow: ["float"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

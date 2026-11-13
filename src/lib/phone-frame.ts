/**
 * On desktop the resident app renders inside a phone frame (routes/resident.tsx). Portaled UI
 * (vaul drawers) reads this element so it opens inside the frame instead of over the page.
 * null = no frame (phones, or outside /resident): portals go to document.body as usual.
 */
import { createContext, useContext } from "react";

export const PhoneFrameContext = createContext<HTMLElement | null>(null);

export function usePhoneFrame() {
  return useContext(PhoneFrameContext);
}

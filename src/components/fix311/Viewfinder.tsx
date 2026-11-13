import { Camera } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Camera viewfinder with corner brackets (SPEC §4.1). It is a styled file input with
 * capture="environment", so phones open the rear camera and desktops open a file picker.
 */
export function Viewfinder({
  preview,
  onPhoto,
  className,
}: {
  preview?: string | undefined;
  onPhoto: (file: File) => void;
  className?: string | undefined;
}) {
  const corner = "absolute size-7 border-white";
  return (
    <label
      className={cn(
        "relative flex cursor-pointer items-center justify-center overflow-hidden rounded-card bg-ink text-white focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-lake",
        className,
      )}
    >
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPhoto(f);
        }}
      />
      {preview ? <img src={preview} alt="Your photo" className="absolute inset-0 size-full object-cover" /> : null}
      <span aria-hidden="true" className={cn(corner, "top-4 left-4 rounded-tl-tile border-t-[3px] border-l-[3px]")} />
      <span aria-hidden="true" className={cn(corner, "top-4 right-4 rounded-tr-tile border-t-[3px] border-r-[3px]")} />
      <span aria-hidden="true" className={cn(corner, "bottom-4 left-4 rounded-bl-tile border-b-[3px] border-l-[3px]")} />
      <span aria-hidden="true" className={cn(corner, "right-4 bottom-4 rounded-br-tile border-r-[3px] border-b-[3px]")} />
      {preview ? null : (
        <span className="flex flex-col items-center gap-3">
          <span className="inline-flex size-16 items-center justify-center rounded-full bg-white text-ink">
            <Camera className="size-7" aria-hidden="true" />
          </span>
          <span className="text-body-strong">Take a photo</span>
        </span>
      )}
    </label>
  );
}

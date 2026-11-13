import { useState } from "react";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { NEIGHBORS, YOU } from "@/lib/demo-content";
import { DemoPhoto } from "./DemoPhoto";
import { NeighborStack } from "./NeighborStack";
import { StatusTracker } from "./StatusTracker";
import { HonestyTag } from "./HonestyTag";
import { toast } from "sonner";

/**
 * Report confirmation bottom sheet (vaul). The duplicate case: neighbors already reported this,
 * so the primary action is "Add my +1".
 */
export function ReportSheet({ trigger }: { trigger: React.ReactNode }) {
  const [joined, setJoined] = useState(false);
  const people = joined ? [...NEIGHBORS.slice(0, 4), YOU] : NEIGHBORS.slice(0, 4);
  return (
    <Drawer>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent className="mx-auto max-w-[480px] rounded-t-sheet border-0 shadow-float">
        <div className="px-5 pt-2 pb-6">
          <div className="flex gap-3">
            <DemoPhoto photo="potholeBefore" showLabel={false} className="size-20 shrink-0 rounded-tile" />
            <div className="min-w-0">
              <DrawerTitle className="text-title-2">Pothole in curb lane</DrawerTitle>
              <DrawerDescription className="mt-0.5 text-caption text-steel">S Woodlawn Ave &amp; E 58th St</DrawerDescription>
              <div className="mt-2 flex gap-1.5">
                <HonestyTag kind="simulated" />
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-card bg-marigold-tint p-3.5">
            <NeighborStack people={people} total={joined ? 5 : 4} size={32} sentence={false} />
            <p className="mt-2 text-body-strong text-ink">
              {joined ? "You're on it with 4 neighbors" : "4 neighbors already reported this"}
            </p>
          </div>

          <StatusTracker step={0} className="mt-5" dates={["Today"]} />

          <div className="mt-6 grid gap-2">
            {joined ? (
              <DrawerClose asChild>
                <Button size="lg">See it on the map</Button>
              </DrawerClose>
            ) : (
              <Button
                size="lg"
                onClick={() => {
                  setJoined(true);
                  toast("Added your +1", { description: "We'll ask you to confirm when it's fixed." });
                }}
              >
                Add my +1
              </Button>
            )}
            <DrawerClose asChild>
              <Button size="lg" variant="ghost">
                Not the same problem
              </Button>
            </DrawerClose>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

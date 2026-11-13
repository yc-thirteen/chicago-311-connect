import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { money } from "@/lib/format";

/** Checkout (SPEC §7.4): "Publish 6 repairs, $1.38M, to residents?" */
export function PublishDialog({
  open,
  onOpenChange,
  count,
  total,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  total: number;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="rounded-card">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-title-1">
            Publish {count.toLocaleString("en-US")} {count === 1 ? "repair" : "repairs"}, {money(total)}, to residents?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-body text-steel">
            Every report on these blocks gets a reply from the City with the month of the repair. Residents see the month, never the cost.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11">Not yet</AlertDialogCancel>
          <AlertDialogAction className="h-11" onClick={onConfirm}>Publish plan</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

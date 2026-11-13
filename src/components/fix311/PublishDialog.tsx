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

/** Publish the repair schedule: what the City will repair next, when, and what it will cost. */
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
          <AlertDialogTitle className="text-title-1">Publish repair schedule?</AlertDialogTitle>
          <AlertDialogDescription className="text-body text-ink">
            This is what the City will repair next, when, and what it will cost.{" "}
            <span className="whitespace-nowrap">{"\u2014\u00a0City\u00a0of\u00a0Chicago"}</span>
          </AlertDialogDescription>
          <p className="text-caption text-steel">
            {count.toLocaleString("en-US")} {count === 1 ? "project" : "projects"}, {money(total)}{" "}
            predicted. Residents on these blocks see the month and the predicted cost.
          </p>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11">Not yet</AlertDialogCancel>
          <AlertDialogAction className="h-11" onClick={onConfirm}>
            Publish repair schedule
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

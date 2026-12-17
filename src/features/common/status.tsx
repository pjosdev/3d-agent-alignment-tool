import { Badge } from "@/components/ui/badge";

import {
  ANNOTATION_STATUSES,
  type AnnotationStatus,
  type StatusCounts,
} from "../../../shared/model";

export const STATUS_BADGE_CLASSES: Record<AnnotationStatus, string> = {
  open: "bg-amber-100 text-amber-900",
  agreed: "bg-emerald-100 text-emerald-900",
  rejected: "bg-red-100 text-red-900",
};

export function StatusBadge({ status }: { status: AnnotationStatus }) {
  return <Badge className={STATUS_BADGE_CLASSES[status]}>{status}</Badge>;
}

export function StatusCountBadges({ counts }: { counts: StatusCounts }) {
  const presentStatuses = ANNOTATION_STATUSES.filter((status) => counts[status] > 0);
  return (
    <div className="flex gap-1">
      {presentStatuses.map((status) => (
        <Badge key={status} className={STATUS_BADGE_CLASSES[status]}>
          {counts[status]} {status}
        </Badge>
      ))}
    </div>
  );
}

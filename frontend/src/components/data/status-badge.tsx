import { Badge, type Tone } from "@/components/ui/badge";
import { humanize } from "@/lib/utils";

const TONES: Record<string, Tone> = {
  draft: "gray", identified: "gray", pending: "amber", pending_approval: "amber", preparing: "amber",
  submitted: "blue", issued: "blue", open: "blue", scheduled: "sky", in_transit: "sky", confirmed: "blue", processing: "indigo",
  under_evaluation: "indigo", quoted: "indigo",
  approved: "green", awarded: "green", accepted: "green", paid: "green", completed: "green", received: "green", delivered: "green",
  fully_delivered: "teal", installation_completed: "teal", ordered: "teal", posted: "green", in_stock: "green", allocated: "violet",
  partially_delivered: "amber", partially_paid: "amber", partially_received: "amber", installation_pending: "violet",
  rejected: "red", lost: "red", overdue: "red", cancelled: "gray", expired: "gray", closed: "gray", released: "gray", consumed: "teal",
  receipt: "green", issue: "blue", return: "amber", adjustment_in: "teal", adjustment_out: "red",
  info: "sky", warning: "amber", danger: "red", success: "green",
};

export function StatusBadge({ status, label }: { status: string | null | undefined; label?: string | null }) {
  if (!status) return null;
  return <Badge tone={TONES[status] ?? "gray"}>{label ?? humanize(status)}</Badge>;
}

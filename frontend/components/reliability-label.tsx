import { CircleAlertIcon, CircleCheckIcon, CircleDotIcon } from "lucide-react";
import type { Reliability } from "@/lib/farm/types";

const LEVEL = {
  stronger: { icon: CircleCheckIcon, text: "Stronger evidence", className: "text-brand-70" },
  moderate: { icon: CircleDotIcon, text: "Moderate evidence", className: "text-programme" },
  weak: { icon: CircleAlertIcon, text: "Weak evidence", className: "text-[#a01010]" },
};

export function ReliabilityLabel({ value, details }: { value: Reliability; details?: boolean }) {
  const { icon: Icon, text, className } = LEVEL[value.level];
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <span className={`flex items-center gap-1.5 font-semibold ${className}`}>
        <Icon className="size-4" aria-hidden="true" />
        {text}
      </span>
      {details && (
        <ul className="ml-4 list-disc space-y-1 text-muted-foreground print:text-[9pt] print:leading-snug">
          {value.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

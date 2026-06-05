import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const ChartCard = ({
  title,
  subtitle,
  children,
  action,
  warningBorder,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
  warningBorder?: boolean;
}) => (
  <Card
    className={cn(
      "bg-[var(--gradient-card)] shadow-[var(--shadow-card)] transition-colors",
      warningBorder ? "border-warning/60" : "border-border/60"
    )}
  >
    <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
      <div>
        <CardTitle className="text-base font-semibold tracking-tight">{title}</CardTitle>
        {subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </CardHeader>
    <CardContent className="pt-2">{children}</CardContent>
  </Card>
);

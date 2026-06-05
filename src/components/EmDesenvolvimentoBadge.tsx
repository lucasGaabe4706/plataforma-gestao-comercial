import { Construction } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const EmDesenvolvimentoBadge = () => {
  return (
    <div className="mb-4 flex justify-end">
      <Badge
        variant="secondary"
        className="flex items-center gap-2 text-sm px-3 py-1"
      >
        <Construction className="h-4 w-4" />
        Página em desenvolvimento
      </Badge>
    </div>
  );
};

export default EmDesenvolvimentoBadge;

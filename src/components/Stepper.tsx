import { Package, FileText, CheckCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface Step {
  id: number;
  title: string;
  icon: React.ReactNode;
  path: string;
}

const steps: Step[] = [
  { id: 1, title: "Produtos", icon: <Package className="h-5 w-5" />, path: "/comercial/propostas/produtos" },
  { id: 2, title: "Dados", icon: <FileText className="h-5 w-5" />, path: "/comercial/propostas/dados" },
  { id: 3, title: "Revisão", icon: <CheckCircle className="h-5 w-5" />, path: "/comercial/propostas/revisao" },
];

interface StepperProps {
  currentStep: number;
}

export const Stepper = ({ currentStep }: StepperProps) => {
  return (
    <div className="w-full bg-accent dark:bg-black py-6 transition-colors duration-500 border-b border-border">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-center">
          {steps.map((step, index) => (
            <div key={step.id} className="flex items-center">
              {/* 🔹 Círculo e título */}
              <div className="flex flex-col items-center">
                <div
                  className={cn(
                    "flex h-12 w-12 items-center justify-center rounded-full transition-all duration-300",
                    currentStep >= step.id
                      ? "bg-primary text-primary-foreground shadow-md dark:bg-white dark:text-black"
                      : "bg-muted text-muted-foreground dark:bg-neutral-800 dark:text-gray-300"
                  )}
                >
                  {step.icon}
                </div>

                <span
                  className={cn(
                    "mt-2 text-sm font-medium transition-colors",
                    currentStep >= step.id
                      ? "text-primary dark:text-white"
                      : "text-muted-foreground dark:text-gray-400"
                  )}
                >
                  {step.title}
                </span>
              </div>

              {/* 🔹 Linha entre os passos */}
              {index < steps.length - 1 && (
                <div
                  className={cn(
                    "mx-4 h-1 w-20 md:w-32 rounded-full transition-colors duration-300",
                    currentStep > step.id
                      ? "bg-primary dark:bg-white"
                      : "bg-muted dark:bg-gray-700"
                  )}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

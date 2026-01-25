import { Button } from "../ui/button";
import {
  ArrowLeft,
  Users,
  ShoppingBag,
  HardHat,
  Briefcase,
  GraduationCap,
} from "lucide-react";

export type VisitorType =
  | "visitor"
  | "customer"
  | "contractor"
  | "interview"
  | "employee_orientation";

interface VisitorTypeStepProps {
  onNext: (type: VisitorType) => void;
  onBack: () => void;
  visitorName: string;
}

const visitorTypes = [
  {
    id: "visitor" as VisitorType,
    label: "Visitor",
    icon: Users,
    color: "bg-blue-100 text-blue-600",
  },
  {
    id: "customer" as VisitorType,
    label: "Customer",
    icon: ShoppingBag,
    color: "bg-green-100 text-green-600",
  },
  {
    id: "vendor" as VisitorType,
    label: "Vendor",
    icon: HardHat,
    color: "bg-orange-100 text-orange-600",
  },
  {
    id: "interview" as VisitorType,
    label: "Interview",
    icon: Briefcase,
    color: "bg-purple-100 text-purple-600",
  },
  {
    id: "employee_orientation" as VisitorType,
    label: "Employee Orientation",
    icon: GraduationCap,
    color: "bg-indigo-100 text-indigo-600",
  },
];

export function VisitorTypeStep({
  onNext,
  onBack,
  visitorName,
}: VisitorTypeStepProps) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#1D326D] to-[#0f1f4d] p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-12 max-w-2xl w-full">
        <Button variant="ghost" onClick={onBack} className="mb-6 -ml-2">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>

        <h2 className="mb-2">Welcome, {visitorName}!</h2>
        <p className="text-gray-600 mb-8">Please select your visit type</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visitorTypes.map((type) => {
            const Icon = type.icon;
            return (
              <button
                key={type.id}
                onClick={() => onNext(type.id)}
                className="flex items-center gap-4 p-6 border-2 border-gray-200 rounded-xl hover:border-[#B6771D] hover:shadow-md transition-all text-left group"
              >
                <div
                  className={`p-3 rounded-lg ${type.color} group-hover:scale-110 transition-transform`}
                >
                  <Icon className="w-6 h-6" />
                </div>
                <span className="font-medium">{type.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

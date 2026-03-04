import { Button } from "../ui/button";
import {
  ArrowLeft,
  Users,
  ShoppingBag,
  HardHat,
  Briefcase,
  GraduationCap,
} from "lucide-react";
import { TabletBackground } from "./TabletBackground";

export type VisitorType =
  | "visitor"
  | "vendor"
  | "interview"
  | "employee_orientation"
  | "meeting"
  | "others";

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
  {
    id: "meeting" as VisitorType,
    label: "Meeting",
    icon: Briefcase,
    color: "bg-indigo-100 text-indigo-600",
  },
  {
    id: "others" as VisitorType,
    label: "Others",
    icon: ShoppingBag,
    color: "bg-green-100 text-green-600",
  },
];

export function VisitorTypeStep({
  onNext,
  onBack,
  visitorName,
}: VisitorTypeStepProps) {
  return (
    <TabletBackground>
      <div className="bg-white rounded-none md:rounded-2xl shadow-2xl md:shadow-2xl p-14 md:p-12 w-full min-h-screen md:min-h-0 flex flex-col justify-start md:justify-center md:max-w-2xl">
        <Button variant="ghost" onClick={onBack} className="mb-6 -ml-2 self-start">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>

        <h2 className="mb-2 text-2xl sm:text-2xl">
          Welcome, <span className="font-bold">{visitorName}</span>!
        </h2>
        <p className="text-gray-600 text-lg sm:text-base mb-6 sm:mb-8">
          Please select your visit type
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-4">
          {visitorTypes.map((type) => {
            const Icon = type.icon;
            return (
              <button
                key={type.id}
                onClick={() => onNext(type.id)}
                className="flex items-center gap-6 md:gap-4 p-6 md:p-6 border-2 border-gray-200 rounded-xl hover:border-[#B6771D] hover:shadow-md transition-all text-left group min-h-[140px] md:min-h-0"
              >
                <div
                  className={`p-5 md:p-3 rounded-xl ${type.color} group-hover:scale-110 transition-transform`}
                >
                  <Icon className="w-8 h-8 md:w-6 md:h-6" />
                </div>
                <span className="font-semibold text-xl md:font-medium md:text-base">
                  {type.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </TabletBackground>
  );
}



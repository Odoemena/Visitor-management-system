import { Button } from "../ui/button";
import { CheckCircle } from "lucide-react";
import type { VisitorType } from "./VisitorTypeStep";

interface ConfirmationScreenProps {
  visitorName: string;
  visitorPhone: string;
  visitorType: VisitorType;
  onReset: () => void;
}

const visitorTypeLabels: Record<VisitorType, string> = {
  visitor: "Visitor",
  customer: "Customer",
  contractor: "Contractor",
  interview: "Interview",
  employee_orientation: "Employee Orientation",
};

export function ConfirmationScreen({
  visitorName,
  visitorPhone,
  visitorType,
  onReset,
}: ConfirmationScreenProps) {
  const currentTime = new Date().toLocaleString();

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#1D326D] to-[#0f1f4d]">
      <div className="bg-white rounded-2xl shadow-2xl p-12 max-w-md w-full text-center">
        <div className="flex justify-center mb-6">
          <div className="bg-green-100 p-4 rounded-full">
            <CheckCircle className="w-16 h-16 text-green-600" />
          </div>
        </div>

        <h2 className="mb-2">Sign In Successful!</h2>
        <p className="text-gray-600 mb-8">Welcome to our facility</p>

        <div className="bg-gray-50 rounded-xl p-6 mb-8 text-left">
          <div className="space-y-3">
            <div>
              <p className="text-sm text-gray-500">Visitor Name</p>
              <p className="font-medium">{visitorName}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Visit Type</p>
              <p className="font-medium">{visitorTypeLabels[visitorType]}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Phone Number</p>
              <p className="font-medium">{visitorPhone}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Sign In Time</p>
              <p className="font-medium">{currentTime}</p>
            </div>
          </div>
        </div>

        <div className="space-y-3 text-sm text-gray-600 mb-8">
          <p>✓ Please collect your visitor badge at gate</p>
          <p>✓ Remember to wear your badge at all times</p>
          <p>✓ Don't forget to sign out when you leave</p>
        </div>

        <Button
          onClick={onReset}
          className="w-full h-12 bg-[#0A0150] hover:bg-[#0b0343] text-white"
        >
          Return to Home
        </Button>
      </div>
    </div>
  );
}

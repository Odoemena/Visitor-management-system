import { Button } from "../ui/button";
import { CheckCircle } from "lucide-react";

interface SignOutConfirmationProps {
  visitorName: string;
  visitorPhone: string;
  onReset: () => void;
}

export function SignOutConfirmation({
  visitorName,
  visitorPhone,
  onReset,
}: SignOutConfirmationProps) {
  const currentTime = new Date().toLocaleString();

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="bg-white rounded-2xl shadow-2xl p-12 max-w-md w-full text-center">
        <div className="flex justify-center mb-6">
          <div className="bg-green-100 p-4 rounded-full">
            <CheckCircle className="w-16 h-16 text-green-600" />
          </div>
        </div>

        <h2 className="mb-2">Sign Out Successful!</h2>
        <p className="text-gray-600 mb-8">Thank you for visiting</p>

        <div className="bg-gray-50 rounded-xl p-6 mb-8 text-left">
          <div className="space-y-3">
            <div>
              <p className="text-sm text-gray-500">Visitor Name</p>
              <p className="font-medium">{visitorName}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Phone Number</p>
              <p className="font-medium">{visitorPhone}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Sign Out Time</p>
              <p className="font-medium">{currentTime}</p>
            </div>
          </div>
        </div>

        <p className="text-gray-600 mb-8">
          Have a great day! We hope to see you again soon.
        </p>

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

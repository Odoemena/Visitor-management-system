import { Button } from "../ui/button";
import { TabletBackground } from "./TabletBackground";
import { CheckCircle } from "lucide-react";

interface SignOutConfirmationProps {
  visitorName: string;
  onReset: () => void;
}

export function SignOutConfirmation({
  visitorName,
  onReset,
}: SignOutConfirmationProps) {
  const currentTime = new Date().toLocaleString();

  return (
    <TabletBackground>
      <div className="bg-white rounded-none md:rounded-2xl shadow-2xl md:shadow-2xl p-14 md:p-12 w-full text-center min-h-screen md:min-h-0 flex flex-col justify-start md:justify-center md:max-w-md">
        <div className="flex justify-center mb-5 sm:mb-6">
          <div className="bg-green-100 p-4 sm:p-4 rounded-full">
            <CheckCircle className="w-14 h-14 sm:w-16 sm:h-16 text-green-600" />
          </div>
        </div>

        <h2 className="mb-2 text-2xl sm:text-2xl">Sign Out Successful!</h2>
        <p className="text-gray-600 text-lg sm:text-base mb-6 sm:mb-8">
          Thank you for visiting
        </p>

        <div className="bg-gray-50 rounded-xl p-5 sm:p-6 mb-6 sm:mb-8 text-left">
          <div className="space-y-3">
            <div>
              <p className="text-base sm:text-sm text-gray-500">Visitor Name</p>
              <p className="font-medium text-lg sm:text-base">{visitorName}</p>
            </div>
            <div>
              <p className="text-base sm:text-sm text-gray-500">Sign Out Time</p>
              <p className="font-medium text-lg sm:text-base">{currentTime}</p>
            </div>
          </div>
        </div>

        <p className="text-gray-600 text-lg sm:text-base mb-6 sm:mb-8">
          Have a great day! We hope to see you again soon.
        </p>

        <Button
          onClick={onReset}
          className="w-full h-12 sm:h-12 bg-[#1D326D] hover:bg-[#14285b] text-white"
        >
          Return to Home
        </Button>
      </div>
    </TabletBackground>
  );
}



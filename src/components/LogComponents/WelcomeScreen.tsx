import { Button } from "../ui/button";
import logo from "../../assets/fmdq-logo 2.png";
import { TabletBackground } from "./TabletBackground";

interface WelcomeScreenProps {
  onSignIn: () => void;
  onSignOut: () => void;
}

export function WelcomeScreen({ onSignIn, onSignOut }: WelcomeScreenProps) {
  return (
    <TabletBackground>
      <div className="bg-white rounded-none md:rounded-2xl shadow-2xl md:shadow-2xl p-14 md:p-12 w-full text-center min-h-screen md:min-h-0 flex flex-col justify-start md:justify-center md:max-w-md">
        <div className="flex justify-center mb-6 sm:mb-8">
          <div className="bg-white rounded-xl px-6 py-3 shadow">
            <img src={logo} alt="FMDQ Logo" className="h-16 sm:h-16 object-contain" />
          </div>
        </div>
        <h1 className="mb-2 text-2xl sm:text-2xl">Visitor Management System</h1>
        <p className="text-gray-600 text-lg sm:text-base mb-6 sm:mb-8">
          Welcome! Please select an option to continue
        </p>

        <div className="space-y-4">
          <Button
            onClick={onSignIn}
            className="w-full h-14 sm:h-14 text-white bg-[#1D326D] hover:bg-[#14285b]"
          >
            Sign In
          </Button>
          <Button
            onClick={onSignOut}
            variant="outline"
            className="w-full h-14 sm:h-14 border-2"
          >
            Sign Out
          </Button>
        </div>
      </div>
    </TabletBackground>
  );
}



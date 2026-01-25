import { Button } from "../ui/button";
import logo from "../../assets/fmdq-logo 2.png";

interface WelcomeScreenProps {
  onSignIn: () => void;
  onSignOut: () => void;
}

export function WelcomeScreen({ onSignIn, onSignOut }: WelcomeScreenProps) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#1D326D] to-[#0f1f4d]">
      <div className="bg-white rounded-2xl shadow-2xl p-12 max-w-md w-full text-center">
        <div className="flex justify-center mb-8">
          <img src={logo} alt="FMDQ Logo" className="h-16 object-contain" />
        </div>
        <h1 className="mb-2">Visitor Management System</h1>
        <p className="text-gray-600 mb-8">
          Welcome! Please select an option to continue
        </p>

        <div className="space-y-4">
          <Button
            onClick={onSignIn}
            className="w-full h-14 text-white bg-[#0A0150] hover:bg-[#1D326D]"
          >
            Sign In
          </Button>
          <Button
            onClick={onSignOut}
            variant="outline"
            className="w-full h-14 border-2"
          >
            Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}

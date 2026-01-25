import { useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { ArrowLeft, LogOut } from "lucide-react";

interface SignOutScreenProps {
  onBack: () => void;
  onSignOut: (name: string) => void;
}

export function SignOutScreen({ onBack, onSignOut }: SignOutScreenProps) {
  const [name, setName] = useState("");

  const handleSignOut = () => {
    const trimmedName = name.trim();
    if (trimmedName) {
      onSignOut(trimmedName);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#1D326D] to-[#0f1f4d]">
      <div className="bg-white rounded-2xl shadow-2xl p-12 max-w-md w-full">
        <Button variant="ghost" onClick={onBack} className="mb-6 -ml-2">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>

        <div className="flex justify-center mb-6">
          <div className="bg-orange-100 p-4 rounded-full">
            <LogOut className="w-12 h-12 text-orange-600" />
          </div>
        </div>

        <h2 className="mb-2 text-center">Sign Out</h2>
        <p className="text-gray-600 mb-8 text-center">
          Please enter your name to complete sign out
        </p>

        <div className="space-y-4">
          <div>
            <Label htmlFor="signout-name">Full Name</Label>
            <Input
              id="signout-name"
              type="text"
              placeholder="John Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === "Enter") {
                  handleSignOut();
                }
              }}
              className="mt-2 h-12"
              autoFocus
            />
          </div>
          <Button
            onClick={handleSignOut}
            disabled={!name.trim()}
            className="w-full h-12 bg-[#0A0150] hover:bg-[#0b0343] text-white"
          >
            Complete Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}

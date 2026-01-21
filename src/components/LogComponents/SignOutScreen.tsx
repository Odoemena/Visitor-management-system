import { useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { ArrowLeft, LogOut } from "lucide-react";

interface SignOutScreenProps {
  onBack: () => void;
  onSignOut: (name: string, phone: string) => void;
}

export function SignOutScreen({ onBack, onSignOut }: SignOutScreenProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const handleSignOut = () => {
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    if (trimmedName && trimmedPhone) {
      onSignOut(trimmedName, trimmedPhone);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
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
          <div>
            <Label htmlFor="signout-phone">Phone Number</Label>
            <Input
              id="signout-phone"
              type="tel"
              placeholder="08012345678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === "Enter") {
                  handleSignOut();
                }
              }}
              className="mt-2 h-12"
            />
          </div>

          <Button
            onClick={handleSignOut}
            disabled={!name.trim() || !phone.trim()}
            className="w-full h-12 bg-[#0A0150] hover:bg-[#0b0343] text-white"
          >
            Complete Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}

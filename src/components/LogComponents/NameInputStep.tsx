import { useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { ArrowLeft } from "lucide-react";
import logo from "../../assets/fmdq-logo 2.png";

interface NameInputStepProps {
  onNext: (name: string, phone: string) => void;
  onBack: () => void;
}

export function NameInputStep({ onNext, onBack }: NameInputStepProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const handleNext = () => {
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    if (trimmedName && trimmedPhone) {
      onNext(trimmedName, trimmedPhone);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#1D326D] to-[#0f1f4d]">
      <div className="bg-white rounded-2xl shadow-2xl p-12 max-w-md w-full">
        <div className="flex justify-center mb-6">
          <img src={logo} alt="FMDQ Logo" className="h-12 object-contain" />
        </div>
        <Button variant="ghost" onClick={onBack} className="mb-6 -ml-2">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>

        <h2 className="mb-2">Enter Your Name</h2>
        <p className="text-gray-600 mb-8">
          Please provide your full name to continue
        </p>

        <div className="space-y-4">
          <div>
            <Label htmlFor="name">Full Name</Label>
            <Input
              id="name"
              type="text"
              placeholder="John Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === "Enter") {
                  handleNext();
                }
              }}
              className="mt-2 h-12"
              autoFocus
            />
          </div>
          <div>
            <Label htmlFor="phone">Phone Number</Label>
            <Input
              id="phone"
              type="tel"
              placeholder="08012345678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === "Enter") {
                  handleNext();
                }
              }}
              className="mt-2 h-12"
            />
          </div>

          <Button
            onClick={handleNext}
            disabled={!name.trim() || !phone.trim()}
            className="w-full h-12 text-white bg-[#0A0150] hover:bg-[#0b0343]"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

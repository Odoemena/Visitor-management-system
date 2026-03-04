import { useState } from "react";
import { Button } from "../ui/button";
import { TabletBackground } from "./TabletBackground";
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
  const [phoneError, setPhoneError] = useState("");

  const normalizeName = (value: string) => value.replace(/\d/g, "");
  const normalizePhone = (value: string) => value.replace(/[^\d]/g, "");
  const isValidPhone = (value: string) => {
    const digits = normalizePhone(value);
    return /^\d{11}$/.test(digits);
  };

  const handleNext = () => {
    const trimmedName = name.trim();
    const trimmedPhone = normalizePhone(phone).slice(0, 11);
    if (!trimmedName || !trimmedPhone) return;
    if (!isValidPhone(trimmedPhone)) {
      setPhoneError("Phone number must be 11 digits");
      return;
    }
    setPhoneError("");
    onNext(trimmedName, trimmedPhone);
  };

  return (
    <TabletBackground>
      <div className="bg-white rounded-none md:rounded-2xl shadow-2xl md:shadow-2xl p-14 md:p-12 w-full min-h-screen md:min-h-0 flex flex-col justify-start md:justify-center md:max-w-md">
        <div className="flex justify-center mb-5 sm:mb-6">
          <div className="bg-white rounded-xl px-6 py-3 shadow">
            <img src={logo} alt="FMDQ Logo" className="h-12 sm:h-12 object-contain" />
          </div>
        </div>
        <Button variant="ghost" onClick={onBack} className="mb-6 -ml-2 self-start">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>

        <h2 className="mb-2 text-2xl sm:text-2xl">Enter Your Name</h2>
        <p className="text-gray-600 text-lg sm:text-base mb-6 sm:mb-8">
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
              onChange={(e) => setName(normalizeName(e.target.value))}
              onKeyPress={(e) => {
                if (e.key === "Enter") {
                  handleNext();
                }
              }}
              className="mt-2 h-12 sm:h-12 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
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
              onChange={(e) => {
                const value = normalizePhone(e.target.value).slice(0, 11);
                setPhone(value);
                if (!value) {
                  setPhoneError("");
                } else if (value.length !== 11) {
                  setPhoneError("Phone number must be 11 digits");
                } else {
                  setPhoneError("");
                }
              }}
              onKeyPress={(e) => {
                if (e.key === "Enter") {
                  handleNext();
                }
              }}
              className="mt-2 h-12 sm:h-12 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
              inputMode="numeric"
              pattern="\d*"
              maxLength={11}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
            />
            {phoneError ? (
              <p className="text-sm text-red-600 mt-2">{phoneError}</p>
            ) : null}
          </div>

          <Button
            onClick={handleNext}
            disabled={!name.trim() || !phone.trim() || !isValidPhone(phone)}
            className="w-full h-12 sm:h-12 text-white bg-[#1D326D] hover:bg-[#14285b]"
          >
            Next
          </Button>
        </div>
      </div>
    </TabletBackground>
  );
}



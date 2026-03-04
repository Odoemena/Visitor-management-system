import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import logo from "../../assets/fmdq-logo 2.png";

export function StaffInputStep({
  onNext,
  onBack,
}: {
  onNext: (staffName: string) => void;
  onBack: () => void;
}) {
  const [staffName, setStaffName] = useState("");

  const handleNext = () => {
    const trimmed = staffName.trim();
    if (!trimmed) return;
    onNext(trimmed);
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

        <h2 className="mb-2">Staff Name</h2>
        <p className="text-gray-600 mb-8">
          Enter the name of the staff member you're visiting.
        </p>

        <div className="space-y-4">
          <div>
            <Label htmlFor="staff-name">Staff Name</Label>
            <Input
              id="staff-name"
              type="text"
              placeholder="Jane Doe"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === "Enter") {
                  handleNext();
                }
              }}
              className="mt-2 h-12"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
          </div>

          <Button
            onClick={handleNext}
            disabled={!staffName.trim()}
            className="w-full h-12 text-white bg-[#0A0150] hover:bg-[#0b0343]"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

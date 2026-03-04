import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "../ui/button";
import { TabletBackground } from "./TabletBackground";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import logo from "../../assets/fmdq-logo 2.png";

export function StaffNameChoiceStep({
  onYes,
  onNo,
  onBack,
}: {
  onYes: (name: string) => void;
  onNo: () => void;
  onBack: () => void;
}) {
  const [name, setName] = useState("");
  const normalizeName = (value: string) => value.replace(/\d/g, "");
  const trimmedName = name.trim();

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

        <h2 className="mb-2 text-2xl sm:text-2xl">
          Do you want to see a particular staff?
        </h2>
        <p className="text-gray-600 text-lg sm:text-base mb-6 sm:mb-8">
          If yes, please type the staff name below.
        </p>

        <div className="space-y-4">
          <div>
            <Label htmlFor="staff-name-choice">Staff Name (optional)</Label>
            <Input
              id="staff-name-choice"
              type="text"
              placeholder="e.g. Jane Doe"
              value={name}
              onChange={(e) => setName(normalizeName(e.target.value))}
              onKeyPress={(e) => {
                if (e.key === "Enter" && trimmedName) {
                  onYes(trimmedName);
                }
              }}
              className="mt-2 h-12 sm:h-12 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D]"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
          <Button
            onClick={() => onYes(trimmedName)}
            disabled={!trimmedName}
            className="w-full h-12 sm:h-12 text-white bg-[#1D326D] hover:bg-[#14285b]"
          >
            Yes, continue
          </Button>
          <Button
            onClick={onNo}
            variant="outline"
            className="w-full h-12 sm:h-12 border-2"
          >
            No, continue
          </Button>
        </div>
      </div>
    </TabletBackground>
  );
}

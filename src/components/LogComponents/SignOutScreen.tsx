import { useState } from "react";
import { Button } from "../ui/button";
import { TabletBackground } from "./TabletBackground";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { ArrowLeft, LogOut } from "lucide-react";

export interface SignOutMatch {
  id: string;
  visitorName: string | null;
  phoneNumber: string | null;
  checkInTime: string | null;
  hostStaff: string | null;
}

interface SignOutScreenProps {
  onBack: () => void;
  onSignOut: (identifier: string) => void;
  onSelectMatch: (visitId: string) => void;
  matches?: SignOutMatch[];
  loading?: boolean;
  feedbackMessage?: string;
  feedbackTone?: "neutral" | "error" | "success";
}

export function SignOutScreen({
  onBack,
  onSignOut,
  onSelectMatch,
  matches = [],
  loading = false,
  feedbackMessage = "",
  feedbackTone = "neutral",
}: SignOutScreenProps) {
  const [identifier, setIdentifier] = useState("");
  const normalizePhone = (value: string) => value.replace(/[^\d]/g, "");
  const normalizedPhone = normalizePhone(identifier).slice(0, 11);
  const isValidPhone = normalizedPhone.length === 11;

  const handleSignOut = () => {
    if (isValidPhone) {
      onSignOut(normalizedPhone);
    }
  };

  const feedbackClassName =
    feedbackTone === "error"
      ? "border-red-200 bg-red-50 text-red-700"
      : feedbackTone === "success"
        ? "border-green-200 bg-green-50 text-green-700"
        : "border-[#D9E0EC] bg-[#F8FAFD] text-[#5A657D]";

  return (
    <TabletBackground>
      <div className="bg-white rounded-none md:rounded-2xl shadow-2xl md:shadow-2xl p-14 md:p-12 w-full min-h-screen md:min-h-0 flex flex-col justify-start md:justify-center md:max-w-md">
        <Button variant="ghost" onClick={onBack} className="mb-6 -ml-2 self-start">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>

        <div className="flex justify-center mb-5 sm:mb-6">
          <div className="bg-orange-100 p-4 sm:p-4 rounded-full">
            <LogOut className="w-12 h-12 sm:w-12 sm:h-12 text-orange-600" />
          </div>
        </div>

        <h2 className="mb-2 text-center text-2xl sm:text-2xl">Sign Out</h2>
        <p className="text-gray-600 text-lg sm:text-base mb-6 sm:mb-8 text-center">
          Enter your phone number to complete sign out
        </p>

        <div className="space-y-4">
          <div>
            <Label htmlFor="signout-identifier">Phone Number</Label>
            <Input
              id="signout-identifier"
              type="tel"
              placeholder="08012345678"
              value={identifier}
              onChange={(e) =>
                setIdentifier(normalizePhone(e.target.value).slice(0, 11))
              }
              onKeyPress={(e) => {
                if (e.key === "Enter") {
                  handleSignOut();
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
              autoFocus
            />
            {identifier && !isValidPhone ? (
              <p className="text-sm text-red-600 mt-2">
                Phone number must be 11 digits
              </p>
            ) : null}
          </div>
          <Button
            onClick={handleSignOut}
            disabled={!isValidPhone || loading}
            className="w-full h-12 sm:h-12 bg-[#1D326D] hover:bg-[#14285b] text-white"
          >
            {loading ? "Searching..." : "Complete Sign Out"}
          </Button>
          {feedbackMessage ? (
            <div className={`rounded-xl border px-3 py-2 text-sm ${feedbackClassName}`}>
              {feedbackMessage}
            </div>
          ) : null}
          {matches.length > 0 ? (
            <div className="mt-2 rounded-xl border border-[#D9E0EC] p-3 bg-[#F8FAFD]">
              <p className="text-sm text-[#1D326D] mb-2">
                {matches.length > 1
                  ? "Multiple matches found. Select your visit:"
                  : "Matching visit found. Select your visit:"}
              </p>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {matches.map((match) => (
                  <button
                    type="button"
                    key={match.id}
                    onClick={() => onSelectMatch(match.id)}
                    className="w-full text-left px-3 py-2 rounded-lg border border-[#D5D8DF] bg-white hover:bg-[#F3F6FC]"
                  >
                    <p className="text-sm text-[#1D326D] font-medium">
                      {match.visitorName || "Unknown Visitor"}{" "}
                      {match.phoneNumber ? `(${match.phoneNumber})` : ""}
                    </p>
                    <p className="text-xs text-[#6A7388]">
                      Host: {match.hostStaff || "N/A"} | Check-in:{" "}
                      {match.checkInTime
                        ? new Date(match.checkInTime).toLocaleString()
                        : "N/A"}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </TabletBackground>
  );
}



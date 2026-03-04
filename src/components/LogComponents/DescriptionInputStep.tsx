import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { TabletBackground } from "./TabletBackground";

export function DescriptionInputStep({
  onNext,
  onBack,
}: {
  onNext: (description: string) => void;
  onBack: () => void;
}) {
  const MAX_DESCRIPTION_LENGTH = 250;
  const [description, setDescription] = useState("");

  return (
    <TabletBackground>
      <div className="bg-white rounded-none md:rounded-2xl shadow-2xl md:shadow-2xl p-14 md:p-12 w-full min-h-screen md:min-h-0 flex flex-col justify-start md:justify-center md:max-w-md">
        <Button variant="ghost" onClick={onBack} className="mb-6 -ml-2 self-start">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>

        <h2 className="mb-2 text-2xl sm:text-2xl">Purpose of Visit</h2>
        <p className="text-gray-600 text-lg sm:text-base mb-6 sm:mb-8">
          Please describe the purpose of this visit.
        </p>

        <div className="space-y-4">
          <div>
            <Label htmlFor="visit-description">Description</Label>
            <textarea
              id="visit-description"
              placeholder="e.g. Delivery, meeting, documentation"
              value={description}
              onChange={(e) =>
                setDescription(e.target.value.slice(0, MAX_DESCRIPTION_LENGTH))
              }
              maxLength={MAX_DESCRIPTION_LENGTH}
              rows={4}
              className="mt-2 w-full border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D326D] px-4 py-3 resize-none"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
            <p className="text-xs text-gray-500 mt-1 text-right">
              {description.length}/{MAX_DESCRIPTION_LENGTH}
            </p>
          </div>

          <Button
            onClick={() => onNext(description.trim())}
            disabled={!description.trim()}
            className="w-full h-12 sm:h-12 text-white bg-[#1D326D] hover:bg-[#14285b]"
          >
            Continue
          </Button>
        </div>
      </div>
    </TabletBackground>
  );
}

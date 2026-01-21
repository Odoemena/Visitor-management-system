import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { WelcomeScreen } from "./LogComponents/WelcomeScreen";
import { NameInputStep } from "./LogComponents/NameInputStep";
import {
  VisitorTypeStep,
  type VisitorType,
} from "./LogComponents/VisitorTypeStep";
import { TermsAndConditions } from "./LogComponents/TermsAndCondition";
import { ConfirmationScreen } from "./LogComponents/ConfirmationScreen";
import { SignOutScreen } from "./LogComponents/SignOutScreen";
import { SignOutConfirmation } from "./LogComponents/SignOutConfirmation";
import { StaffInputStep } from "./LogComponents/StaffInputStep";
import { usersApi, visitsApi } from "../utils/api";

type Step =
  | "welcome"
  | "name-input"
  | "visitor-type"
  | "staff-input"
  | "terms"
  | "confirmation"
  | "sign-out"
  | "sign-out-confirmation";

interface VisitorData {
  name: string;
  phone: string;
  type: VisitorType | null;
  staffName: string;
  signature: string;
}

const visitTypeLabels: Record<VisitorType, string> = {
  visitor: "Visitor",
  customer: "Customer",
  contractor: "Contractor",
  interview: "Interview",
  employee_orientation: "Employee Orientation",
};

export function TabletCheckIn({ onBack }: { onBack: () => void }) {
  const [currentStep, setCurrentStep] = useState<Step>("welcome");
  const [visitorData, setVisitorData] = useState<VisitorData>({
    name: "",
    phone: "",
    type: null,
    staffName: "",
    signature: "",
  });

  const handleSignIn = () => setCurrentStep("name-input");
  const handleSignOut = () => setCurrentStep("sign-out");

  const handleNameSubmit = (name: string, phone: string) => {
    setVisitorData((prev) => ({ ...prev, name, phone }));
    setCurrentStep("visitor-type");
  };

  const handleVisitorTypeSelect = (type: VisitorType) => {
    setVisitorData((prev) => ({ ...prev, type, staffName: "" }));

    // ✅ Only "visitor" asks for staff name
    if (type === "visitor") {
      setCurrentStep("staff-input");
    } else {
      setCurrentStep("terms");
    }
  };
  const handleStaffSubmit = (staffName: string) => {
    setVisitorData((prev) => ({ ...prev, staffName }));
    setCurrentStep("terms");
  };

  const createVisit = async (data: VisitorData) => {
    if (!data.type) return;

    const staffName = data.staffName.trim() || "N/A";
    let staffId = "unknown";

    if (data.staffName.trim()) {
      try {
        const response = await usersApi.getStaff();
        const staffList = Array.isArray(response.data)
          ? response.data
          : response.data?.staff;
        const match = staffList?.find(
          (staff: { id: string; name: string }) =>
            staff.name.toLowerCase() === data.staffName.trim().toLowerCase(),
        );
        if (match?.id) {
          staffId = match.id;
        }
      } catch (error) {
        console.error("Failed to load staff list:", error);
      }
    }

    const visitTypeLabel = visitTypeLabels[data.type] ?? data.type;

    try {
      await visitsApi.create({
        visitorName: data.name,
        phone: data.phone,
        email: null,
        organization: null,
        staffId,
        staffName,
        purpose: visitTypeLabel,
        visitType: visitTypeLabel,
      });
    } catch (error) {
      console.error("Failed to create visit:", error);
    }
  };

  const handleTermsComplete = async (signature: string) => {
    const nextData = { ...visitorData, signature };
    setVisitorData(nextData);
    await createVisit(nextData);
    setCurrentStep("confirmation");
  };

  const handleSignOutComplete = (name: string, phone: string) => {
    setVisitorData((prev) => ({ ...prev, name, phone }));
    setCurrentStep("sign-out-confirmation");
  };

  const handleReset = () => {
    setCurrentStep("welcome");
    setVisitorData({
      name: "",
      phone: "",
      type: null,
      staffName: " ",
      signature: "",
    });
  };

  const handleBackToWelcome = () => setCurrentStep("welcome");
  const handleBackToName = () => setCurrentStep("name-input");
  const handleBackToVisitorType = () => setCurrentStep("visitor-type");

  const handleBackToHome = () => {
    handleReset(); // optional but recommended so it always restarts cleanly
    onBack();
  };

  return (
    <>
      {/* Back Button (same UI style as AdminPanel) */}
      <button
        onClick={handleBackToHome}
        className="fixed top-6 left-6 z-50 flex items-center gap-2 px-4 py-2 bg-white text-gray-700 rounded-lg shadow hover:bg-gray-50 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Home
      </button>

      {currentStep === "welcome" && (
        <WelcomeScreen onSignIn={handleSignIn} onSignOut={handleSignOut} />
      )}

      {currentStep === "name-input" && (
        <NameInputStep onNext={handleNameSubmit} onBack={handleBackToWelcome} />
      )}

      {currentStep === "visitor-type" && (
        <VisitorTypeStep
          onNext={handleVisitorTypeSelect}
          onBack={handleBackToName}
          visitorName={visitorData.name}
        />
      )}
      {currentStep === "staff-input" && (
        <StaffInputStep
          onNext={handleStaffSubmit}
          onBack={handleBackToVisitorType}
        />
      )}
      {currentStep === "terms" && (
        <TermsAndConditions
          onComplete={handleTermsComplete}
          onBack={handleBackToVisitorType}
          visitorName={visitorData.name}
          visitType={visitorData.type ?? undefined}
          staffName={visitorData.staffName || undefined}
        />
      )}

      {currentStep === "confirmation" && visitorData.type && (
        <ConfirmationScreen
          visitorName={visitorData.name}
          visitorPhone={visitorData.phone}
          visitorType={visitorData.type}
          onReset={handleReset}
        />
      )}

      {currentStep === "sign-out" && (
        <SignOutScreen
          onBack={handleBackToWelcome}
          onSignOut={handleSignOutComplete}
        />
      )}

      {currentStep === "sign-out-confirmation" && (
        <SignOutConfirmation
          visitorName={visitorData.name}
          visitorPhone={visitorData.phone}
          onReset={handleReset}
        />
      )}
    </>
  );
}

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
import { supabase } from "../supabase-client";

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
    const visitTypeLabel = visitTypeLabels[data.type] ?? data.type;

    try {
      const { error } = await supabase.from("visits").insert({
        visitor_name: data.name,
        phone_number: data.phone,
        visit_type: visitTypeLabel,
        host_staff: staffName,
        check_in_time: new Date().toISOString(),
        check_out_time: null,
        status: "Pending Approval",
        duration_minutes: null,
      });
      if (error) {
        throw error;
      }
    } catch (error) {
      console.error("Failed to create visit:", error);
    }
  };

  const updateSignOut = async (name: string) => {
    const trimmedName = name.trim();
    if (!trimmedName) return;

    try {
      const { data, error } = await supabase
        .from("visits")
        .select("id, check_in_time")
        .eq("visitor_name", trimmedName)
        .is("check_out_time", null)
        .order("check_in_time", { ascending: false })
        .limit(1);

      if (error) {
        throw error;
      }

      const visit = data?.[0];
      if (!visit) {
        console.warn("No active visit found for sign-out name:", trimmedName);
        return;
      }

      const checkOutTime = new Date();
      let durationMinutes: number | null = null;

      if (visit.check_in_time) {
        const checkIn = new Date(visit.check_in_time).getTime();
        const checkOut = checkOutTime.getTime();
        if (!Number.isNaN(checkIn)) {
          durationMinutes = Math.max(
            0,
            Math.round((checkOut - checkIn) / 60000),
          );
        }
      }

      const { error: updateError } = await supabase
        .from("visits")
        .update({
          check_out_time: checkOutTime.toISOString(),
          status: "Completed",
          duration_minutes: durationMinutes,
        })
        .eq("id", visit.id);

      if (updateError) {
        throw updateError;
      }
    } catch (error) {
      console.error("Failed to sign out visit:", error);
    }
  };

  const handleTermsComplete = async (signature: string) => {
    const nextData = { ...visitorData, signature };
    setVisitorData(nextData);
    await createVisit(nextData);
    setCurrentStep("confirmation");
  };

  const handleSignOutComplete = async (name: string) => {
    setVisitorData((prev) => ({ ...prev, name }));
    await updateSignOut(name);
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
        className="fixed top-4 left-4 z-50 flex items-center gap-2 px-3 py-1.5 text-sm bg-white text-gray-700 rounded-lg shadow hover:bg-gray-50 transition-colors"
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
          onReset={handleReset}
        />
      )}
    </>
  );
}

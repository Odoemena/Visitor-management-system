import { useState } from "react";
import { toast, Toaster } from "sonner";
import { WelcomeScreen } from "./LogComponents/WelcomeScreen";
import { NameInputStep } from "./LogComponents/NameInputStep";
import {
  VisitorTypeStep,
  type VisitorType,
} from "./LogComponents/VisitorTypeStep";
import { TermsAndConditions } from "./LogComponents/TermsAndCondition";
import { ConfirmationScreen } from "./LogComponents/ConfirmationScreen";
import {
  SignOutScreen,
  type SignOutMatch,
} from "./LogComponents/SignOutScreen";
import { SignOutConfirmation } from "./LogComponents/SignOutConfirmation";
import { OthersInputStep } from "./LogComponents/OthersInputStep";
import { StaffNameChoiceStep } from "./LogComponents/StaffNameChoiceStep";
import { DescriptionInputStep } from "./LogComponents/DescriptionInputStep";
import { supabase } from "../supabase-client";
import { projectId, publicAnonKey } from "../utils/supabase/info";
import { createVisitFromApi } from "../utils/server-api";

type Step =
  | "welcome"
  | "name-input"
  | "visitor-type"
  | "description-input"
  | "staff-choice"
  | "others-input"
  | "terms"
  | "confirmation"
  | "sign-out"
  | "sign-out-confirmation";

interface VisitorData {
  name: string;
  phone: string;
  description: string;
  type: VisitorType | null;
  staffName: string;
  otherVisitType: string;
  signature: string;
}

const visitTypeLabels: Record<VisitorType, string> = {
  visitor: "Visitor",
  vendor: "Vendor",
  interview: "Interview",
  employee_orientation: "Employee Orientation",
  meeting: "Meeting",
  others: "Others",
};

export function TabletCheckIn({ onBack: _onBack }: { onBack: () => void }) {
  const [currentStep, setCurrentStep] = useState<Step>("welcome");
  const [signOutLoading, setSignOutLoading] = useState(false);
  const [signOutMatches, setSignOutMatches] = useState<SignOutMatch[]>([]);
  const [signOutFeedback, setSignOutFeedback] = useState<{
    message: string;
    tone: "neutral" | "error" | "success";
  }>({ message: "", tone: "neutral" });
  const [visitorData, setVisitorData] = useState<VisitorData>({
    name: "",
    phone: "",
    description: "",
    type: null,
    staffName: "",
    otherVisitType: "",
    signature: "",
  });
  const apiBaseUrl = `https://${projectId}.supabase.co/functions/v1/server`;

  const handleSignIn = () => setCurrentStep("name-input");
  const handleSignOut = () => {
    setSignOutMatches([]);
    setSignOutLoading(false);
    setSignOutFeedback({ message: "", tone: "neutral" });
    setCurrentStep("sign-out");
  };

  const handleNameSubmit = (name: string, phone: string) => {
    setVisitorData((prev) => ({ ...prev, name, phone }));
    setCurrentStep("visitor-type");
  };

  const handleVisitorTypeSelect = (type: VisitorType) => {
    setVisitorData((prev) => ({
      ...prev,
      type,
      staffName: "",
      otherVisitType: "",
    }));

    if (type === "others") {
      setCurrentStep("others-input");
      return;
    }

    setCurrentStep("description-input");
  };
  const handleOtherVisitTypeSubmit = (note: string) => {
    setVisitorData((prev) => ({ ...prev, otherVisitType: note }));
    setCurrentStep("description-input");
  };
  const handleDescriptionSubmit = (description: string) => {
    setVisitorData((prev) => ({ ...prev, description }));
    setCurrentStep("staff-choice");
  };

  const getAuthHeaders = async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    const roleSessionRaw =
      typeof window !== "undefined"
        ? window.localStorage.getItem("vms_role_session")
        : null;
    const roleSession = roleSessionRaw ? JSON.parse(roleSessionRaw) : null;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      apikey: publicAnonKey,
    };

    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    } else if (roleSession?.email && roleSession?.role) {
      headers["x-role-email"] = roleSession.email;
      headers["x-role"] = roleSession.role;
    }

    return headers;
  };

  const writeAuditLog = async (
    action: string,
    details: Record<string, unknown>,
  ) => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      const roleSessionRaw =
        typeof window !== "undefined"
          ? window.localStorage.getItem("vms_role_session")
          : null;
      const roleSession = roleSessionRaw ? JSON.parse(roleSessionRaw) : null;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        apikey: publicAnonKey,
      };

      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      } else if (roleSession?.email && roleSession?.role) {
        headers["x-role-email"] = roleSession.email;
        headers["x-role"] = roleSession.role;
      }

      await fetch(`${apiBaseUrl}/audit/log`, {
        method: "POST",
        headers,
        body: JSON.stringify({ action, details }),
      });
    } catch {
      // Audit telemetry should never block kiosk check-in flow.
    }
  };

  const createVisit = async (data: VisitorData) => {
    if (!data.type) return;

    const staffName = data.staffName.trim() || "N/A";
    const visitTypeLabel =
      data.type === "others"
        ? `Others - ${data.otherVisitType || "N/A"}`
        : visitTypeLabels[data.type] ?? data.type;

    try {
      const created = await createVisitFromApi({
        visitorName: data.name,
        phone: data.phone,
        purpose: data.description || "",
        visitType: visitTypeLabel,
        staffName,
      });

      await writeAuditLog("visit_created", {
        visitId: created?.visit?.id ?? null,
        visitorName: data.name,
        hostStaff: staffName,
        description: data.description || null,
        visitType: visitTypeLabel,
        source: "tablet_checkin",
      });
    } catch (error) {
      console.error("Failed to create visit:", error);
    }
  };

  const signOutByQuery = async (identifier: string) => {
    const normalizedPhone = identifier.replace(/[^\d]/g, "").slice(0, 11);
    if (normalizedPhone.length !== 11) {
      const message = "Phone number must be 11 digits";
      setSignOutFeedback({ message, tone: "error" });
      toast.error(message);
      return;
    }

    setSignOutLoading(true);
    setSignOutFeedback({ message: "", tone: "neutral" });
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`${apiBaseUrl}/visits/signout`, {
        method: "POST",
        headers,
        body: JSON.stringify({ query: normalizedPhone }),
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        const message = payload?.error || "No visit record found";
        setSignOutFeedback({ message, tone: "error" });
        toast.error(message);
        return;
      }

      if (payload?.signedOut && payload?.visit) {
        const visitorName = String(payload.visit.visitorName || "Visitor");
        setVisitorData((prev) => ({ ...prev, name: visitorName }));
        setSignOutMatches([]);
        setSignOutFeedback({ message: "", tone: "neutral" });
        setCurrentStep("sign-out-confirmation");
        return;
      }

      if (payload?.requiresSelection && Array.isArray(payload?.matches)) {
        const nextMatches = payload.matches as SignOutMatch[];
        setSignOutMatches(nextMatches);
        setSignOutFeedback({
          message:
            nextMatches.length > 1
              ? "Multiple active visits matched. Select your visit below."
              : "One matching active visit found. Select your visit below.",
          tone: "neutral",
        });
        return;
      }

      const message = payload?.message || "No visit record found";
      setSignOutFeedback({ message, tone: "error" });
      toast.error(message);
    } catch (error) {
      console.error("Failed to sign out visit:", error);
      const message = "No visit record found";
      setSignOutFeedback({ message, tone: "error" });
      toast.error(message);
    } finally {
      setSignOutLoading(false);
    }
  };

  const signOutByVisitId = async (visitId: string) => {
    if (!visitId) return;
    setSignOutLoading(true);
    setSignOutFeedback({ message: "", tone: "neutral" });
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`${apiBaseUrl}/visits/signout`, {
        method: "POST",
        headers,
        body: JSON.stringify({ visitId }),
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        const message = payload?.error || "No visit record found";
        setSignOutFeedback({ message, tone: "error" });
        toast.error(message);
        return;
      }

      if (payload?.signedOut && payload?.visit) {
        const visitorName = String(payload.visit.visitorName || "Visitor");
        setVisitorData((prev) => ({ ...prev, name: visitorName }));
        setSignOutMatches([]);
        setSignOutFeedback({ message: "", tone: "neutral" });
        setCurrentStep("sign-out-confirmation");
        return;
      }

      const message = payload?.message || "No visit record found";
      setSignOutFeedback({ message, tone: "error" });
      toast.error(message);
    } catch (error) {
      console.error("Failed to sign out selected visit:", error);
      const message = "No visit record found";
      setSignOutFeedback({ message, tone: "error" });
      toast.error(message);
    } finally {
      setSignOutLoading(false);
    }
  };

  const handleTermsComplete = async (signature: string) => {
    const nextData = { ...visitorData, signature };
    setVisitorData(nextData);
    await createVisit(nextData);
    setCurrentStep("confirmation");
  };

  const handleSignOutComplete = async (identifier: string) => {
    await signOutByQuery(identifier);
  };

  const handleReset = () => {
    setCurrentStep("welcome");
    setSignOutMatches([]);
    setSignOutLoading(false);
    setSignOutFeedback({ message: "", tone: "neutral" });
    setVisitorData({
      name: "",
      phone: "",
      description: "",
      type: null,
      staffName: " ",
      otherVisitType: "",
      signature: "",
    });
  };

  const handleBackToWelcome = () => {
    setSignOutMatches([]);
    setSignOutLoading(false);
    setSignOutFeedback({ message: "", tone: "neutral" });
    setCurrentStep("welcome");
  };
  const handleBackToName = () => setCurrentStep("name-input");
  const handleBackToVisitorType = () => setCurrentStep("visitor-type");
  const handleBackToDescription = () => setCurrentStep("description-input");

  return (
    <>
      <Toaster position="top-right" richColors />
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
      {currentStep === "staff-choice" && (
        <StaffNameChoiceStep
          onYes={(name) => {
            setVisitorData((prev) => ({
              ...prev,
              staffName: name,
            }));
            setCurrentStep("terms");
          }}
          onNo={() => setCurrentStep("terms")}
          onBack={handleBackToDescription}
        />
      )}
      {currentStep === "others-input" && (
        <OthersInputStep
          onNext={handleOtherVisitTypeSubmit}
          onBack={handleBackToVisitorType}
        />
      )}
      {currentStep === "description-input" && (
        <DescriptionInputStep
          onNext={handleDescriptionSubmit}
          onBack={handleBackToVisitorType}
        />
      )}
      {currentStep === "terms" && (
        <TermsAndConditions
          onComplete={handleTermsComplete}
          onBack={handleBackToVisitorType}
          visitorName={visitorData.name}
          visitType={visitorData.type ?? undefined}
          visitTypeNote={visitorData.otherVisitType}
          staffName={visitorData.staffName || undefined}
        />
      )}

      {currentStep === "confirmation" && visitorData.type && (
        <ConfirmationScreen
          visitorName={visitorData.name}
          visitorPhone={visitorData.phone}
          visitorType={visitorData.type}
          visitTypeLabelOverride={
            visitorData.type === "others"
              ? `Others - ${visitorData.otherVisitType || "N/A"}`
              : undefined
          }
          onReset={handleReset}
        />
      )}

      {currentStep === "sign-out" && (
        <SignOutScreen
          onBack={handleBackToWelcome}
          onSignOut={handleSignOutComplete}
          onSelectMatch={signOutByVisitId}
          matches={signOutMatches}
          loading={signOutLoading}
          feedbackMessage={signOutFeedback.message}
          feedbackTone={signOutFeedback.tone}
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

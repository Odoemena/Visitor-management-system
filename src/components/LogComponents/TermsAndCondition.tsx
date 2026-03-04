import { useState, useRef, useEffect } from "react";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { ArrowLeft, Loader2 } from "lucide-react";
import type { VisitorType } from "./VisitorTypeStep";
import { TabletBackground } from "./TabletBackground";

interface TermsAndConditionsProps {
  onComplete: (signature: string) => void | Promise<void>;
  onBack: () => void;
  visitorName: string;

  // ✅ optional (so TabletCheckIn can pass them safely)
  visitType?: VisitorType;
  visitTypeNote?: string;
  staffName?: string;
}

export function TermsAndConditions({
  onComplete,
  onBack,
  visitorName,
  visitType,
  visitTypeNote,
  staffName,
}: TermsAndConditionsProps) {
  const [agreed, setAgreed] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const context = canvas.getContext("2d");
      if (context) {
        context.lineCap = "round";
        context.strokeStyle = "#1e40af";
        context.lineWidth = 2;
        contextRef.current = context;
      }
    }
  }, []);

  const startDrawing = ({
    nativeEvent,
  }: React.MouseEvent<HTMLCanvasElement>) => {
    const { offsetX, offsetY } = nativeEvent;
    contextRef.current?.beginPath();
    contextRef.current?.moveTo(offsetX, offsetY);
    setIsDrawing(true);
  };

  const draw = ({ nativeEvent }: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const { offsetX, offsetY } = nativeEvent;
    contextRef.current?.lineTo(offsetX, offsetY);
    contextRef.current?.stroke();
    setHasSignature(true);
  };

  const stopDrawing = () => {
    contextRef.current?.closePath();
    setIsDrawing(false);
  };

  // Touch event handlers
  const startDrawingTouch = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    const offsetX = touch.clientX - rect.left;
    const offsetY = touch.clientY - rect.top;

    contextRef.current?.beginPath();
    contextRef.current?.moveTo(offsetX, offsetY);
    setIsDrawing(true);
  };

  const drawTouch = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!isDrawing) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    const offsetX = touch.clientX - rect.left;
    const offsetY = touch.clientY - rect.top;

    contextRef.current?.lineTo(offsetX, offsetY);
    contextRef.current?.stroke();
    setHasSignature(true);
  };

  const stopDrawingTouch = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    contextRef.current?.closePath();
    setIsDrawing(false);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (canvas && context) {
      context.clearRect(0, 0, canvas.width, canvas.height);
      setHasSignature(false);
    }
  };

  const handleComplete = async () => {
    if (!agreed || !hasSignature || isSubmitting) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const startedAt = Date.now();
    setIsSubmitting(true);
    try {
      const signatureData = canvas.toDataURL();
      await Promise.resolve(onComplete(signatureData));
      const elapsed = Date.now() - startedAt;
      const minVisibleMs = 700;
      if (elapsed < minVisibleMs) {
        await new Promise((resolve) =>
          setTimeout(resolve, minVisibleMs - elapsed),
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const visitTypeLabel = visitType
    ? visitType === "others" && visitTypeNote
      ? `others - ${visitTypeNote}`
      : String(visitType).replaceAll("_", " ")
    : "";

  return (
    <TabletBackground>
      {isSubmitting ? (
        <div className="fixed inset-0 z-50 bg-[#0f1f4d]/45 backdrop-blur-[1px] flex items-center justify-center">
          <div className="bg-white rounded-2xl shadow-xl px-6 py-5 flex items-center gap-3">
            <Loader2 className="w-5 h-5 animate-spin text-[#1D326D]" />
            <p className="text-[#1D326D]">Completing sign in...</p>
          </div>
        </div>
      ) : null}
      <div className="bg-white rounded-none md:rounded-2xl shadow-2xl md:shadow-2xl p-14 md:p-12 w-full min-h-screen md:min-h-0 flex flex-col justify-start md:justify-center md:max-w-3xl">
        <Button variant="ghost" onClick={onBack} className="mb-6 -ml-2 self-start">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>

        <h2 className="mb-2 text-2xl sm:text-2xl">Terms & Conditions</h2>

        {/* ✅ Optional context line (won't affect flow) */}
        <p className="text-lg sm:text-base text-gray-600 mb-6">
          Visitor: <span className="font-medium">{visitorName}</span>
          {visitType ? (
            <>
              {" "}
              • Type:{" "}
              <span className="font-medium capitalize">{visitTypeLabel}</span>
            </>
          ) : null}
          {staffName ? (
            <>
              {" "}
              • Staff: <span className="font-medium">{staffName}</span>
            </>
          ) : null}
        </p>

        <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 sm:p-6 mb-6 max-h-80 sm:max-h-64 overflow-y-auto">
          <h3 className="mb-3 text-lg sm:text-base">Visitor Terms and Conditions</h3>

          <div className="space-y-3 text-lg sm:text-base text-gray-700">
            <p>
              By signing in as a visitor, you agree to the following terms and
              conditions:
            </p>

            <ol className="list-decimal list-inside space-y-2 ml-2">
              <li>
                You must wear your visitor badge at all times while on the
                premises.
              </li>
              <li>
                You agree to follow all safety regulations and emergency
                procedures.
              </li>
              <li>
                Photography and video recording are prohibited without prior
                authorization.
              </li>
              <li>
                You must be accompanied by your host at all times unless
                otherwise authorized.
              </li>
              <li>
                You agree not to disclose any confidential information you may
                encounter.
              </li>
              <li>
                FMDQ reserves the right to search bags and belongings upon entry
                and exit.
              </li>
              <li>You must sign out when leaving the premises.</li>
              <li>
                Any violation of these terms may result in immediate removal
                from the premises.
              </li>
            </ol>

            <p className="mt-4">
              The company is not liable for any personal belongings lost or
              damaged while on the premises.
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2 mb-6">
          <Checkbox
            id="terms"
            checked={agreed}
            onCheckedChange={(checked) => setAgreed(checked === true)}
          />
          <label htmlFor="terms" className="text-lg sm:text-base cursor-pointer">
            I have read and agree to the terms and conditions
          </label>
        </div>

        <div className="mb-6">
          <div className="flex items-center justify-between mb-2">
            <Label>Signature</Label>
            <Button
              variant="ghost"
              size="sm"
              onClick={clearSignature}
              type="button"
            >
              Clear
            </Button>
          </div>

          <canvas
            ref={canvasRef}
            width={600}
            height={200}
            onMouseDown={startDrawing}
            onMouseMove={draw}
            onMouseUp={stopDrawing}
            onMouseLeave={stopDrawing}
            onTouchStart={startDrawingTouch}
            onTouchMove={drawTouch}
            onTouchEnd={stopDrawingTouch}
            onTouchCancel={stopDrawingTouch}
            className="border-2 border-gray-300 rounded-lg cursor-crosshair w-full touch-none"
            style={{ maxWidth: "600px" }}
          />

          <p className="text-lg sm:text-base text-gray-500 mt-2">
            Please sign above using the touchpad or touchscreen
          </p>
        </div>

        <Button
          onClick={handleComplete}
          disabled={!agreed || !hasSignature || isSubmitting}
          className="w-full h-14 sm:h-12 bg-[#1D326D] hover:bg-[#14285b] text-white"
        >
          {isSubmitting ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Completing Sign In...
            </span>
          ) : (
            "Complete Sign In"
          )}
        </Button>
      </div>
    </TabletBackground>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <label className="font-medium">{children}</label>;
}



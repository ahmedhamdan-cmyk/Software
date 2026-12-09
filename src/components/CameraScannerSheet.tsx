import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, X, RefreshCw, AlertCircle } from 'lucide-react';

interface CapturedImage {
  base64: string;
  mimeType: string;
  previewUrl: string;
}

interface CameraScannerSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onImageCaptured: (image: CapturedImage) => void;
}

async function compressImageFile(file: File): Promise<CapturedImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذّر قراءة ملف الصورة.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('تنسيق الصورة غير مدعوم.'));
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذّر معالجة الصورة.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        resolve({
          base64: dataUrl,
          mimeType: 'image/jpeg',
          previewUrl: dataUrl,
        });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export const CameraScannerSheet: React.FC<CameraScannerSheetProps> = ({
  isOpen,
  onClose,
  onImageCaptured,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCamInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCameraError(null);
    }
    return () => {
      stopStream();
    };
  }, [isOpen]);

  const startLiveCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('المتصفح لا يدعم الكاميرا المباشرة. استخدم زر كاميرا الهاتف بالأسفل.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        'تعذّر فتح الكاميرا داخل المتصفح. يمكنك التصوير مباشرة عبر زر "كاميرا الهاتف" أو اختيار صورة من المعرض.'
      );
      setCameraActive(false);
    }
  };

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const maxDim = 1400;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      if (width > height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    stopStream();
    onImageCaptured({
      base64: dataUrl,
      mimeType: 'image/jpeg',
      previewUrl: dataUrl,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsProcessing(true);
    setCameraError(null);
    try {
      const captured = await compressImageFile(file);
      stopStream();
      onImageCaptured(captured);
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'تعذّر تحميل الصورة المختارة.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              تصوير نسخة الريسيفر أو الجهاز
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              صوّر شاشة معلومات النسخة (STB Info) على التلفاز أو ملصق الموديل والبوردة
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {cameraActive ? (
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-2xl bg-black aspect-[4/3]">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover"
              />
              {/* Viewfinder framing guide */}
              <div className="pointer-events-none absolute inset-5 border-2 border-dashed border-sky-400/80 rounded-xl flex items-end justify-center pb-2">
                <span className="bg-black/65 text-white text-[11px] px-2.5 py-1 rounded-md">
                  ضع بيانات الموديل و HW/SW داخل الإطار
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={captureFromVideo}
                className="flex-1 min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Camera className="w-5 h-5" />
                <span>التقاط الصورة الآن</span>
              </button>
              <button
                type="button"
                onClick={stopStream}
                className="min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                إلغاء
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {cameraError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{cameraError}</span>
              </div>
            )}

            {/* Primary Android native rear camera trigger */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => nativeCamInputRef.current?.click()}
              className="w-full min-h-[56px] rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-all"
            >
              <Camera className="w-5 h-5" />
              <span>{isProcessing ? 'جاري تجهيز الصورة...' : 'فتح كاميرا الهاتف للتصوير'}</span>
            </button>

            {/* Live web viewfinder fallback / desktop option */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={startLiveCamera}
              className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-medium text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>معاينة الكاميرا المباشرة داخل التطبيق</span>
            </button>

            {/* Gallery upload */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => galleryInputRef.current?.click()}
              className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <ImagePlus className="w-4 h-4" />
              <span>اختيار صورة من الاستوديو / المعرض</span>
            </button>

            <input
              ref={nativeCamInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            <p className="text-xs text-slate-500 dark:text-slate-400 text-center pt-2 leading-relaxed">
              نصيحة: للحصول على أدق نتيجة، صور شاشة <strong>معلومات النسخة (System Info)</strong> أو رقم البوردة بشكل أفقي واضح بدون انعكاس إضاءة.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

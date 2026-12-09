import React, { useEffect, useState } from 'react';
import {
  Camera,
  Search,
  Bookmark,
  BookOpen,
  Sun,
  Moon,
  Loader2,
  SatelliteDish,
  AlertCircle,
  X,
  RotateCcw,
  ArrowLeftRight,
  AlertTriangle,
  Cpu,
} from 'lucide-react';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { CameraScannerSheet } from './components/CameraScannerSheet';
import { ReceiverResultView } from './components/ReceiverResultView';
import { SavedHistoryTab } from './components/SavedHistoryTab';
import { FlashingGuideTab } from './components/FlashingGuideTab';
import { ProcessorsTab } from './components/ProcessorsTab';
import type {
  ConversionActionPreference,
  ConversionContext,
  ReceiverSpecs,
  SavedReceiverRecord,
  SearchTargetType,
  SearchUpdatesResponse,
} from './types';

type AppTab = 'search' | 'processors' | 'history' | 'guide';

const HISTORY_STORAGE_KEY = 'softreceiver_saved_records_v1';
const THEME_STORAGE_KEY = 'softreceiver_theme_v1';

const QUICK_MODELS = [
  'Senator 999',
  'Starsat SR-2000HD Extreme',
  'Qmax MST-999 H4 Plus',
  'Tiger T8 High Class',
  'Nova 10000 Pro',
];

function loadSavedRecords(): SavedReceiverRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedReceiverRecord[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('search');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === 'dark') return true;
      if (stored === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [query, setQuery] = useState('');
  const [targetType, setTargetType] = useState<SearchTargetType>('all');
  const [isConverted, setIsConverted] = useState(false);
  const [originalModel, setOriginalModel] = useState('');
  const [convertedModel, setConvertedModel] = useState('');
  const [preferredAction, setPreferredAction] = useState<ConversionActionPreference>('auto');

  const [scannerOpen, setScannerOpen] = useState(false);

  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [extractedSpecs, setExtractedSpecs] = useState<ReceiverSpecs | null>(null);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchResult, setSearchResult] = useState<SearchUpdatesResponse | null>(null);
  const [savedRecords, setSavedRecords] = useState<SavedReceiverRecord[]>(() =>
    loadSavedRecords()
  );
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(savedRecords));
    } catch {
      // Ignore quota errors
    }
  }, [savedRecords]);

  const buildConversionContext = (): ConversionContext => ({
    isConverted,
    originalModel: originalModel.trim() || undefined,
    convertedModel: convertedModel.trim() || undefined,
    preferredAction,
  });

  const persistToHistory = (
    searchQuery: string,
    resultData: SearchUpdatesResponse,
    specsUsed?: ReceiverSpecs | null,
    conversionUsed?: ConversionContext | null
  ) => {
    const title =
      resultData.structured?.receiverTitle ||
      specsUsed?.model ||
      searchQuery;
    const newId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newRecord: SavedReceiverRecord = {
      id: newId,
      query: searchQuery,
      receiverTitle: title,
      chipsetAndBoard: resultData.structured?.chipsetAndBoard || specsUsed?.processor,
      latestFirmwareVersion: resultData.structured?.firmware?.latestVersion,
      latestChannelTitle: resultData.structured?.channelList?.title,
      specs: specsUsed ?? undefined,
      conversion: conversionUsed?.isConverted ? conversionUsed : undefined,
      result: resultData,
      savedAt: new Date().toISOString(),
      isFavorite: false,
    };

    setSavedRecords((prev) => {
      const deduped = prev.filter(
        (item) => item.receiverTitle.toLowerCase() !== title.toLowerCase()
      );
      return [newRecord, ...deduped].slice(0, 30);
    });
    setActiveRecordId(newId);
  };

  const runSearch = async (
    overrideQuery?: string,
    overrideSpecs?: ReceiverSpecs | null,
    overrideConversion?: ConversionContext | null
  ) => {
    const effectiveQuery = (overrideQuery ?? query).trim();
    const effectiveSpecs = overrideSpecs !== undefined ? overrideSpecs : extractedSpecs;
    const effectiveConversion: ConversionContext =
      overrideConversion ?? buildConversionContext();

    const hasConversionInput = Boolean(
      effectiveConversion.originalModel || effectiveConversion.convertedModel
    );

    if (!effectiveQuery && !effectiveSpecs?.model && !hasConversionInput) {
      setErrorMsg('اكتب اسم الريسيفر أو رقم النسخة/البوردة، أو قم بتصوير شاشة النسخة أولاً.');
      return;
    }

    setErrorMsg(null);
    setIsSearching(true);
    setActiveTab('search');

    try {
      const hasOptionalConversionHints = Boolean(
        effectiveConversion.isConverted ||
          effectiveConversion.originalModel ||
          effectiveConversion.convertedModel ||
          effectiveConversion.preferredAction !== 'auto'
      );

      const res = await fetch('/api/search-updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: effectiveQuery,
          targetType,
          specs: effectiveSpecs ?? undefined,
          conversion: hasOptionalConversionHints ? effectiveConversion : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'تعذّر البحث عن التحديثات حالياً.');
      }

      const typed = data as SearchUpdatesResponse;
      setSearchResult(typed);
      const historyQuery =
        effectiveQuery ||
        [effectiveConversion.originalModel, effectiveConversion.convertedModel]
          .filter(Boolean)
          .join(' ← ') ||
        effectiveSpecs?.model ||
        '';
      persistToHistory(historyQuery, typed, effectiveSpecs, effectiveConversion);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'حدث خطأ في الاتصال بالخادم أثناء البحث.'
      );
    } finally {
      setIsSearching(false);
    }
  };

  const handleImageCaptured = async (image: {
    base64: string;
    mimeType: string;
    previewUrl: string;
  }) => {
    setScannerOpen(false);
    setCapturedPreview(image.previewUrl);
    setErrorMsg(null);
    setIsAnalyzingImage(true);
    setActiveTab('search');

    try {
      const res = await fetch('/api/analyze-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: image.base64,
          mimeType: image.mimeType,
        }),
      });

      const payload = await res.json();
      if (!res.ok || !payload.success) {
        throw new Error(payload.error || 'تعذّر قراءة بيانات الصورة.');
      }

      const specs = payload.data as ReceiverSpecs;
      setExtractedSpecs(specs);

      let nextConversion = buildConversionContext();
      const detectedConverted = Boolean(
        specs.conversionSuspected ||
          specs.conversionStatus === 'converted' ||
          specs.conversionStatus === 'likely_converted'
      );
      if (detectedConverted) {
        const currentScreenModel = [specs.brand, specs.model]
          .filter(Boolean)
          .join(' ')
          .trim();
        setIsConverted(true);
        if (currentScreenModel && !convertedModel) {
          setConvertedModel(currentScreenModel);
        }
        if (specs.detectedOriginalModel && !originalModel) {
          setOriginalModel(specs.detectedOriginalModel);
        }
        nextConversion = {
          isConverted: true,
          originalModel:
            originalModel.trim() || specs.detectedOriginalModel || undefined,
          convertedModel:
            convertedModel.trim() || currentScreenModel || undefined,
          preferredAction,
        };
      }

      const bestQuery =
        specs.suggestedQuery ||
        [specs.brand, specs.model, specs.hardwareVersion].filter(Boolean).join(' ').trim();

      if (bestQuery) {
        setQuery(bestQuery);
        setIsAnalyzingImage(false);
        await runSearch(bestQuery, specs, nextConversion);
      } else {
        setIsAnalyzingImage(false);
      }
    } catch (err) {
      setIsAnalyzingImage(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذّر تحليل الصورة. تأكد من وضوح النص في الصورة أو اكتب اسم الجهاز يدوياً.'
      );
    }
  };

  const clearScannedPhoto = () => {
    setCapturedPreview(null);
    setExtractedSpecs(null);
  };

  const toggleSaveActive = () => {
    if (!activeRecordId) return;
    setSavedRecords((prev) =>
      prev.map((rec) =>
        rec.id === activeRecordId ? { ...rec, isFavorite: !rec.isFavorite } : rec
      )
    );
  };

  const activeRecord = savedRecords.find((r) => r.id === activeRecordId);

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 md:pb-8">
      {/* Top App Bar (non-sticky on mobile to satisfy <=15% sticky cap, sticky on md+) */}
      <header className="md:sticky md:top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className="flex items-center gap-2.5 text-base sm:text-lg font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <SatelliteDish className="w-4 h-4" />
            </span>
            <span>سوفت ريسيفر</span>
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('search')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'search'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              البحث والتصوير
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('processors')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'processors'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              المعالجات
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'history'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              سجل الأجهزة ({savedRecords.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'guide'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              دليل التحديث الآمن
            </button>
          </nav>

          {/* Zone 3: Theme Switch & Install Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن'}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
        {activeTab === 'search' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Search & Camera Column */}
            <div className="lg:col-span-5 space-y-5">
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
                <div className="space-y-1.5">
                  <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    أحدث سوفت وملف قنوات لأي ريسيفر
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                    اكتب اسم الموديل أو رقم البوردة، أو التقط صورة لشاشة معلومات النسخة وسنجلب لك أحدث الملفات من الإنترنت.
                  </p>
                </div>

                {/* Target filter segmented control */}
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  {(
                    [
                      { id: 'all', label: 'سوفت + قنوات' },
                      { id: 'software', label: 'سوفت وير فقط' },
                      { id: 'channels', label: 'ملف قنوات فقط' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTargetType(tab.id)}
                      className={`min-h-[38px] px-2 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        targetType === tab.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Text Input Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runSearch();
                  }}
                  className="space-y-3"
                >
                  <label htmlFor="receiver-query" className="sr-only">
                    اسم الريسيفر أو رقم النسخة
                  </label>
                  <div className="relative">
                    <input
                      id="receiver-query"
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="مثال: سيناتور 999، Starsat 2000، HSP06T0S1..."
                      className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 pl-10 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label="مسح النص"
                        className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Automatic Conversion Detection Hint + Optional Physical Box Comparison */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                        <ArrowLeftRight className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
                        <span>كشف التحويل تلقائياً من النسخة والهاردوير</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsConverted((prev) => !prev)}
                        aria-expanded={isConverted}
                        className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                      >
                        {isConverted ? 'إخفاء المقارنة' : 'اسم العلبة مختلف؟ (اختياري)'}
                      </button>
                    </div>

                    {isConverted && (
                      <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          اختياري: لو مكتوب على علبة الجهاز اسم مختلف عن شاشة التلفاز اكتبه هنا للمطابقة الأدق:
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            id="original-model-input"
                            type="text"
                            value={originalModel}
                            onChange={(e) => setOriginalModel(e.target.value)}
                            placeholder="الموديل على العلبة (اختياري)"
                            className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                          />
                          <input
                            id="converted-model-input"
                            type="text"
                            value={convertedModel}
                            onChange={(e) => setConvertedModel(e.target.value)}
                            placeholder="الاسم على الشاشة (اختياري)"
                            className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Primary Action Buttons (Thumb-friendly >= 48px) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="submit"
                      disabled={isSearching || isAnalyzingImage}
                      className="min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all px-4"
                    >
                      {isSearching ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>جاري الفحص والبحث...</span>
                        </>
                      ) : (
                        <>
                          <Search className="w-4 h-4" />
                          <span>فحص وبحث على الإنترنت</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isSearching || isAnalyzingImage}
                      onClick={() => setScannerOpen(true)}
                      className="min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-60 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all px-4"
                    >
                      <Camera className="w-4 h-4" />
                      <span>تصوير النسخة</span>
                    </button>
                  </div>
                </form>

                {/* Quick popular receiver buttons */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                    تجربة سريعة لأجهزة شائعة:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_MODELS.map((modelName) => (
                      <button
                        key={modelName}
                        type="button"
                        onClick={() => {
                          setQuery(modelName);
                          setIsConverted(false);
                          setOriginalModel('');
                          setConvertedModel('');
                          setPreferredAction('auto');
                          clearScannedPhoto();
                          runSearch(modelName, null, {
                            isConverted: false,
                            preferredAction: 'auto',
                          });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                        dir="ltr"
                      >
                        {modelName}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Extracted Photo Specs Card (if photo was scanned) */}
              {(capturedPreview || extractedSpecs) && (
                <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      البيانات المستخرجة من الصورة
                    </h2>
                    <button
                      type="button"
                      onClick={clearScannedPhoto}
                      className="text-xs text-slate-500 hover:text-rose-600 flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>مسح الصورة</span>
                    </button>
                  </div>

                  {capturedPreview && (
                    <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 max-h-44">
                      <img
                        src={capturedPreview}
                        alt="صورة نسخة الريسيفر"
                        referrerPolicy="no-referrer"
                        className="w-full h-44 object-contain"
                      />
                    </div>
                  )}

                  {isAnalyzingImage ? (
                    <div className="flex items-center gap-2.5 text-sm text-blue-600 dark:text-blue-400 py-2">
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>جاري قراءة الموديل وفحص هل الجهاز عليه تحويل سابق...</span>
                    </div>
                  ) : (
                    extractedSpecs && (
                      <div className="space-y-3">
                        {extractedSpecs.detectedText && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {extractedSpecs.detectedText}
                          </p>
                        )}

                        {(extractedSpecs.conversionStatus === 'converted' ||
                          extractedSpecs.conversionStatus === 'likely_converted' ||
                          extractedSpecs.conversionSuspected) && (
                          <div className="rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                            <div className="space-y-1">
                              <div className="font-semibold">
                                {extractedSpecs.conversionStatus === 'converted'
                                  ? 'كشف تلقائي: الجهاز عليه سوفت تحويل سابق'
                                  : 'كشف تلقائي: يُرجّح وجود سوفت تحويل سابق'}
                              </div>
                              {extractedSpecs.conversionClues && (
                                <p className="leading-relaxed">
                                  {extractedSpecs.conversionClues}
                                </p>
                              )}
                            </div>
                          </div>
                        )}

                        {extractedSpecs.conversionStatus === 'original' &&
                          !extractedSpecs.conversionSuspected && (
                            <div className="rounded-xl border border-emerald-300/70 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/25 p-3 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                              <div className="font-semibold">
                                كشف تلقائي: السوفت يطابق جهازاً أصلياً
                              </div>
                              {extractedSpecs.conversionClues && (
                                <p className="leading-relaxed">
                                  {extractedSpecs.conversionClues}
                                </p>
                              )}
                            </div>
                          )}

                        <div className="grid grid-cols-2 gap-2.5 text-xs">
                          <div>
                            <label className="block text-slate-500 dark:text-slate-400 mb-1">
                              الماركة والموديل
                            </label>
                            <input
                              type="text"
                              value={extractedSpecs.model || ''}
                              onChange={(e) =>
                                setExtractedSpecs((prev) =>
                                  prev ? { ...prev, model: e.target.value } : prev
                                )
                              }
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-slate-900 dark:text-slate-100"
                              dir="ltr"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-500 dark:text-slate-400 mb-1">
                              المعالج / البوردة
                            </label>
                            <input
                              type="text"
                              value={extractedSpecs.processor || ''}
                              onChange={(e) =>
                                setExtractedSpecs((prev) =>
                                  prev ? { ...prev, processor: e.target.value } : prev
                                )
                              }
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-slate-900 dark:text-slate-100"
                              dir="ltr"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-500 dark:text-slate-400 mb-1">
                              HW Version
                            </label>
                            <input
                              type="text"
                              value={extractedSpecs.hardwareVersion || ''}
                              onChange={(e) =>
                                setExtractedSpecs((prev) =>
                                  prev ? { ...prev, hardwareVersion: e.target.value } : prev
                                )
                              }
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-slate-900 dark:text-slate-100"
                              dir="ltr"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-500 dark:text-slate-400 mb-1">
                              SW Version الحالي
                            </label>
                            <input
                              type="text"
                              value={extractedSpecs.softwareVersion || ''}
                              onChange={(e) =>
                                setExtractedSpecs((prev) =>
                                  prev ? { ...prev, softwareVersion: e.target.value } : prev
                                )
                              }
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-slate-900 dark:text-slate-100"
                              dir="ltr"
                            />
                          </div>
                          {(extractedSpecs.customerId || isConverted) && (
                            <div className="col-span-2">
                              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                                Customer / Chip ID
                              </label>
                              <input
                                type="text"
                                value={extractedSpecs.customerId || ''}
                                onChange={(e) =>
                                  setExtractedSpecs((prev) =>
                                    prev ? { ...prev, customerId: e.target.value } : prev
                                  )
                                }
                                placeholder="إن وُجد على الشاشة..."
                                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-slate-900 dark:text-slate-100"
                                dir="ltr"
                              />
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => runSearch()}
                          disabled={isSearching}
                          className="w-full min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>إعادة البحث بالبيانات المعدلة</span>
                        </button>
                      </div>
                    )
                  )}
                </section>
              )}
            </div>

            {/* Results Column */}
            <div className="lg:col-span-7 space-y-5">
              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => runSearch()}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700"
                  >
                    إعادة المحاولة
                  </button>
                </div>
              )}

              {(isSearching || isAnalyzingImage) && (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                  <Loader2 className="w-8 h-8 text-blue-600 dark:text-blue-400 animate-spin mx-auto" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {isAnalyzingImage
                      ? 'جاري تحليل صورة الريسيفر وقراءة البيانات...'
                      : 'جاري البحث على الإنترنت عن أحدث سوفت وملف قنوات...'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    يتم فحص المواقع الرسمية ومنتديات الدعم الموثوقة ومطابقة المعالج والإصدار وحالة التحويل
                  </p>
                </div>
              )}

              {!isSearching && !isAnalyzingImage && searchResult && (
                <ReceiverResultView
                  response={searchResult}
                  isSaved={Boolean(activeRecord?.isFavorite)}
                  onToggleSave={toggleSaveActive}
                  preferredAction={preferredAction}
                  onOpenCamera={() => setScannerOpen(true)}
                  onSwitchConversionAction={(nextAction) => {
                    const nextConv: ConversionContext = {
                      isConverted: true,
                      originalModel:
                        originalModel.trim() ||
                        searchResult.structured?.conversionAnalysis?.detectedOriginalModel ||
                        undefined,
                      convertedModel:
                        convertedModel.trim() ||
                        searchResult.structured?.conversionAnalysis?.currentConvertedSoftware ||
                        undefined,
                      preferredAction: nextAction,
                    };
                    setIsConverted(true);
                    if (nextConv.originalModel) setOriginalModel(nextConv.originalModel);
                    if (nextConv.convertedModel) setConvertedModel(nextConv.convertedModel);
                    setPreferredAction(nextAction);
                    runSearch(query, extractedSpecs, nextConv);
                  }}
                />
              )}

              {!isSearching && !isAnalyzingImage && !searchResult && (
                <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
                  <div className="space-y-2">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      كيف تستخدم التطبيق في 3 خطوات؟
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      مُصمم خصيصاً لفنيي الدش والمستخدمين للوصول لملفات التحديث الصحيحة — حتى للأجهزة المحوّلة بسوفت سابق — دون مخاطرة تلف الجهاز.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                      <div className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                        01
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        اكتب أو صوّر
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        اكتب اسم الجهاز أو افتح الكاميرا وصوّر شاشة «معلومات النسخة» أو فعّل خيار التحويل السابق.
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                      <div className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                        02
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        فحص ومطابقة التحويل
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        يستخرج التطبيق المعالج وHW/Customer ID ويميز بين السوفت الأصلي والتحويلات لمنع رسالة File Error.
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                      <div className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                        03
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        تحديث أو فك تحويل آمن
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        تحصل على روابط السوفت والقنوات المتوافقة، أو خطوات الرجوع للأصلي باللودر والدامب بأمان.
                      </p>
                    </div>
                  </div>
                </section>
              )}
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <SavedHistoryTab
            records={savedRecords}
            onSelectRecord={(rec) => {
              setQuery(rec.query);
              setExtractedSpecs(rec.specs ?? null);
              setIsConverted(Boolean(rec.conversion?.isConverted));
              setOriginalModel(rec.conversion?.originalModel ?? '');
              setConvertedModel(rec.conversion?.convertedModel ?? '');
              setPreferredAction(rec.conversion?.preferredAction ?? 'auto');
              setSearchResult(rec.result);
              setActiveRecordId(rec.id);
              setCapturedPreview(null);
              setActiveTab('search');
            }}
            onRefreshRecord={(rec) => {
              setQuery(rec.query);
              setExtractedSpecs(rec.specs ?? null);
              setIsConverted(Boolean(rec.conversion?.isConverted));
              setOriginalModel(rec.conversion?.originalModel ?? '');
              setConvertedModel(rec.conversion?.convertedModel ?? '');
              setPreferredAction(rec.conversion?.preferredAction ?? 'auto');
              setCapturedPreview(null);
              runSearch(rec.query, rec.specs ?? null, rec.conversion ?? null);
            }}
            onToggleFavorite={(id) =>
              setSavedRecords((prev) =>
                prev.map((r) => (r.id === id ? { ...r, isFavorite: !r.isFavorite } : r))
              )
            }
            onDeleteRecord={(id) => {
              setSavedRecords((prev) => prev.filter((r) => r.id !== id));
              if (activeRecordId === id) setActiveRecordId(null);
            }}
          />
        )}

        {activeTab === 'processors' && (
          <ProcessorsTab
            onQuickSearchModel={(modelQuery) => {
              setQuery(modelQuery);
              setIsConverted(false);
              setOriginalModel('');
              setConvertedModel('');
              setPreferredAction('auto');
              clearScannedPhoto();
              runSearch(modelQuery, null, {
                isConverted: false,
                preferredAction: 'auto',
              });
            }}
          />
        )}

        {activeTab === 'guide' && <FlashingGuideTab />}
      </main>

      {/* Mobile Bottom Navigation Bar (Thumb-Zone Navigation) */}
      <nav
        aria-label="التنقل الرئيسي"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800"
      >
        <div className="grid grid-cols-4 items-center h-16 pb-safe">
          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'search'
                ? 'text-blue-600 dark:text-blue-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Search className="w-5 h-5" />
            <span className="text-[11px]">البحث</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('processors')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'processors'
                ? 'text-blue-600 dark:text-blue-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Cpu className="w-5 h-5" />
            <span className="text-[11px]">المعالجات</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'history'
                ? 'text-blue-600 dark:text-blue-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Bookmark className="w-5 h-5" />
            <span className="text-[11px]">السجل ({savedRecords.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'guide'
                ? 'text-blue-600 dark:text-blue-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span className="text-[11px]">الدليل</span>
          </button>
        </div>
      </nav>

      {/* Camera / Photo Scanner Bottom Sheet */}
      <CameraScannerSheet
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onImageCaptured={handleImageCaptured}
      />

      {/* Offline Status Indicator */}
      <OfflineIndicator />
    </div>
  );
}

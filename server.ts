import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

interface SearchCacheEntry {
  expiresAt: number;
  payload: Record<string, unknown>;
}

const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000;
const searchCache = new Map<string, SearchCacheEntry>();

function getCachedSearch(key: string): Record<string, unknown> | null {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    searchCache.delete(key);
    return null;
  }
  return entry.payload;
}

function setCachedSearch(key: string, payload: Record<string, unknown>): void {
  if (searchCache.size >= 100) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }
  searchCache.set(key, {
    expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
    payload,
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyGeminiError(err: unknown): {
  status: number;
  isRateLimit: boolean;
  userMessage: string;
  details: string;
} {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const upper = raw.toUpperCase();

  if (
    upper.includes('429') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('QUOTA') ||
    upper.includes('RATE LIMIT')
  ) {
    return {
      status: 429,
      isRateLimit: true,
      userMessage:
        'تم تجاوز حد الاستخدام المسموح حالياً (Quota / Rate Limit). انتظر دقيقة ثم أعد المحاولة، أو فعّل مفتاح API على خطة مدفوعة من لوحة Settings > Secrets لزيادة الحصة.',
      details: raw,
    };
  }

  if (
    upper.includes('403') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('API KEY NOT VALID')
  ) {
    return {
      status: 403,
      isRateLimit: false,
      userMessage:
        'مفتاح Gemini API غير صالح أو يفتقد الصلاحيات المطلوبة. يرجى مراجعة المفتاح في لوحة Settings > Secrets.',
      details: raw,
    };
  }

  if (upper.includes('GEMINI_API_KEY IS NOT CONFIGURED')) {
    return {
      status: 500,
      isRateLimit: false,
      userMessage: 'مفتاح GEMINI_API_KEY غير مُعدّ في إعدادات الخادم (Settings > Secrets).',
      details: raw,
    };
  }

  return {
    status: 500,
    isRateLimit: false,
    userMessage: 'تعذّر إتمام الطلب حالياً. حاول مرة أخرى.',
    details: raw,
  };
}

function isRetryableError(err: unknown): boolean {
  const raw = (err instanceof Error ? err.message : String(err ?? '')).toUpperCase();
  return (
    raw.includes('429') ||
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('DEADLINE_EXCEEDED')
  );
}

async function generateWithRetryAndFallback(
  ai: GoogleGenAI,
  buildRequest: (
    model: string,
    thinkingLevel: ThinkingLevel
  ) => GenerateContentParameters
): Promise<GenerateContentResponse> {
  const attempts: Array<{ model: string; thinking: ThinkingLevel; delayMs: number }> = [
    { model: PRIMARY_MODEL, thinking: ThinkingLevel.LOW, delayMs: 0 },
    { model: PRIMARY_MODEL, thinking: ThinkingLevel.LOW, delayMs: 1200 },
    { model: FALLBACK_MODEL, thinking: ThinkingLevel.MINIMAL, delayMs: 600 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }
    try {
      return await ai.models.generateContent(
        buildRequest(attempt.model, attempt.thinking)
      );
    } catch (err) {
      lastError = err;
      if (!isRetryableError(err)) {
        throw err;
      }
    }
  }
  throw lastError;
}

interface ReceiverSpecs {
  brand?: string;
  model?: string;
  processor?: string;
  hardwareVersion?: string;
  softwareVersion?: string;
  softwareDate?: string;
  loaderOrBoard?: string;
  customerId?: string;
  conversionStatus?: 'converted' | 'likely_converted' | 'original' | 'needs_check' | string;
  conversionSuspected?: boolean;
  detectedOriginalModel?: string;
  conversionClues?: string;
}

interface ConversionContext {
  isConverted?: boolean;
  originalModel?: string;
  convertedModel?: string;
  preferredAction?: 'auto' | 'stay_converted' | 'revert_original';
}

interface GroundingSource {
  title: string;
  url: string;
}

function extractJsonBlock(rawText: string): Record<string, unknown> | null {
  const fencedMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : rawText.trim();
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }
  try {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // 1. Analyze receiver info screen / label photo using Gemini Vision
  app.post('/api/analyze-image', async (req: Request, res: Response) => {
    try {
      const { imageBase64, mimeType } = req.body as {
        imageBase64?: string;
        mimeType?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'يرجى إرسال صورة صالحة لبيانات الريسيفر.' });
        return;
      }

      const cleanBase64 = imageBase64.includes(',')
        ? imageBase64.split(',')[1]
        : imageBase64;
      const resolvedMime =
        mimeType && /^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(mimeType)
          ? mimeType === 'image/jpg'
            ? 'image/jpeg'
            : mimeType
          : 'image/jpeg';

      const ai = getAiClient();

      const prompt = `أنت مهندس صيانة أجهزة استقبال فضائية (ريسيفر) خبير في السوق المصري والعربي (أجهزة Senator, Starsat, Tiger, Redline, Qmax, Nova, Truman, KingStar, MediaStar, Geant, Vision, Echolink, Sunplus, GX6605S, Ali3510, Forever).
حلّل هذه الصورة بدقة شديدة (قد تكون صورة شاشة معلومات النسخة STB Info / System Information على التلفاز، أو صورة واجهة الجهاز أو البوردة أو الملصق الخلفي).
استخرج كل البيانات المرئية باللغة الإنجليزية كما تظهر على الشاشة مع ترجمة التوضيح بالعربية عند الحاجة.
إذا كان رقم المعالج أو رقم البوردة غير مكتوب صراحة ولكن يظهر من صيغة Hardware Version مثل HSP06T0S1 أو GX6605S أو 1506TV أو 2507 أو Ali3510 فاكتبه في حقل processor.

مهمتك الأساسية الآن هي **الاكتشاف التلقائي للتحويل (Auto-Detect Conversion)**:
افحص الصورة لتحديد هل الجهاز يعمل على **سوفت وير أصلي** أم عليه **سوفت تحويل سابق (Converted Firmware)** من جهاز آخر:
1. قارن بين الاسم/الماركة الظاهرة في القائمة وبين كود الهاردوير (HW Version) ورقم المعالج وCustomer ID / Vendor ID وSW Version وتاريخ السوفت:
   - مثلاً: كود بوردة Sunplus مثل HSP06... أو 1506TV أو 2507L أو GX6605S أو DK... أو S1506 مع اسم سوفت غير معتاد أو نسخة معدلة (Mod/Convert) أو Customer ID لا يطابق الشركة الظاهرة.
   - أو واجهة قائمة معروفة لجهاز معين (مثل سيناتور أو نوفا أو تايجر أو كيوماكس أو ستارسات) بينما HW Version أو السوفت يدل على بوردة أخرى.
2. حدد conversionStatus بدقة:
   - "converted": متأكد أن السوفت الظاهر هو تحويل لجهاز آخر.
   - "likely_converted": توجد علامات قوية أو هذا الإصدار/البوردة يشتهر بوجود تحويلات عليه.
   - "original": يطابق جهازاً أصلياً بدون مؤشرات تحويل.
   - "needs_check": البيانات غير كافية للحسم (مثلاً صورة غير واضحة أو مجرد اسم موديل بدون HW Version).
3. إذا اشتبهت في تحويل، اكتب الموديل الأصلي المحتمل في detectedOriginalModel (إن أمكن استنتاجه من البوردة/HW Version) واكتب الدليل الفني في conversionClues.
4. أنشئ أفضل جملة بحث suggestedQuery تجمع اسم الموديل وHW Version وSW Version للبحث الدقيق على الإنترنت.`;

      const response = await generateWithRetryAndFallback(ai, (model, thinkingLevel) => ({
        model,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: resolvedMime,
                data: cleanBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              brand: {
                type: Type.STRING,
                description: 'الشركة المصنعة أو الماركة الظاهرة مثل Senator أو Starsat أو Tiger أو Qmax',
              },
              model: {
                type: Type.STRING,
                description: 'الموديل الدقيق للجهاز كما يظهر في الصورة',
              },
              processor: {
                type: Type.STRING,
                description: 'نوع المعالج أو الفلاشة مثل Sunplus 1506TV أو GX6605S أو Ali3510 أو غير محدد',
              },
              hardwareVersion: {
                type: Type.STRING,
                description: 'إصدار الهاردوير HW Version أو رقم البوردة',
              },
              softwareVersion: {
                type: Type.STRING,
                description: 'إصدار السوفت الحالي SW Version',
              },
              softwareDate: {
                type: Type.STRING,
                description: 'تاريخ السوفت أو Build Date الظاهر في الصورة',
              },
              loaderOrBoard: {
                type: Type.STRING,
                description: 'رقم اللودر أو كود البوردة أو السيرفر إن وجد',
              },
              customerId: {
                type: Type.STRING,
                description: 'كود العميل Customer ID أو Chip ID أو Serial/MAC إن ظهر على الشاشة',
              },
              conversionStatus: {
                type: Type.STRING,
                description: 'الحالة التلقائية: converted أو likely_converted أو original أو needs_check',
              },
              conversionSuspected: {
                type: Type.BOOLEAN,
                description: 'true إذا كانت conversionStatus هي converted أو likely_converted',
              },
              detectedOriginalModel: {
                type: Type.STRING,
                description: 'الموديل الأصلي أو عائلة البوردة المتوقعة قبل التحويل إن وُجدت مؤشرات',
              },
              conversionClues: {
                type: Type.STRING,
                description: 'توضيح عربي مختصر لسبب الحكم (لماذا يعتبر محوّل أو أصلي)',
              },
              detectedText: {
                type: Type.STRING,
                description: 'ملخص نصي عربي واضح لما تمت قراءته من الصورة',
              },
              confidence: {
                type: Type.STRING,
                description: 'مستوى وضوح القراءة: high أو medium أو low',
              },
              suggestedQuery: {
                type: Type.STRING,
                description: 'جملة البحث المقترحة لإيجاد أحدث سوفت وير وملف قنوات لهذا الريسيفر',
              },
            },
            required: ['brand', 'model', 'conversionStatus', 'detectedText', 'confidence', 'suggestedQuery'],
          },
        },
      }));

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      res.json({ success: true, data: parsed });
    } catch (err) {
      console.error('Analyze image error:', err);
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({
        error:
          classified.status === 500
            ? 'تعذّر تحليل الصورة حالياً. تأكد من وضوح الصورة وحاول مرة أخرى.'
            : classified.userMessage,
        details: classified.details,
      });
    }
  });

  // 2. Search the internet for latest firmware & channel list using Google Search Grounding
  app.post('/api/search-updates', async (req: Request, res: Response) => {
    try {
      const { query, targetType = 'all', specs, conversion } = req.body as {
        query?: string;
        targetType?: 'all' | 'software' | 'channels';
        specs?: ReceiverSpecs;
        conversion?: ConversionContext;
      };

      const trimmedQuery = (query ?? '').trim();
      const hasConversionModels = Boolean(
        conversion?.originalModel?.trim() || conversion?.convertedModel?.trim()
      );
      if (!trimmedQuery && !specs?.model && !hasConversionModels) {
        res.status(400).json({ error: 'يرجى كتابة اسم الريسيفر أو رقم النسخة للبحث.' });
        return;
      }

      const ai = getAiClient();

      const specsLines: string[] = [];
      if (specs?.brand) specsLines.push(`الماركة: ${specs.brand}`);
      if (specs?.model) specsLines.push(`الموديل الظاهر: ${specs.model}`);
      if (specs?.processor) specsLines.push(`المعالج/البوردة: ${specs.processor}`);
      if (specs?.hardwareVersion) specsLines.push(`HW Version: ${specs.hardwareVersion}`);
      if (specs?.softwareVersion) specsLines.push(`SW Version الحالي: ${specs.softwareVersion}`);
      if (specs?.softwareDate) specsLines.push(`تاريخ السوفت الحالي: ${specs.softwareDate}`);
      if (specs?.loaderOrBoard) specsLines.push(`البوردة/اللودر: ${specs.loaderOrBoard}`);
      if (specs?.customerId) specsLines.push(`Customer / Chip ID: ${specs.customerId}`);
      if (specs?.conversionStatus) {
        specsLines.push(`تقدير تحليل الصورة المبدئي: ${specs.conversionStatus}`);
      }
      if (specs?.conversionSuspected) {
        specsLines.push(`ملاحظة تحليل الصورة: يُشتبه في وجود تحويل (${specs.conversionClues || 'نعم'})`);
      }

      const conversionLines: string[] = [];
      if (conversion?.originalModel) {
        conversionLines.push(`الموديل المكتوب على العلبة/الجهاز (إن أدخله المستخدم): ${conversion.originalModel}`);
      }
      if (conversion?.convertedModel) {
        conversionLines.push(`السوفت/الموديل الظاهر على الشاشة: ${conversion.convertedModel}`);
      }

      let conversionStrategyInstruction = `مهمة التشخيص التلقائي الإلزامية قبل اختيار الملفات:
1. افحص الاستعلام وبيانات HW Version وSW Version وCustomer ID والمعالج عبر بحث جوجل الحي لتحديد **بنفسك تلقائياً** هل هذا الجهاز يعمل على **السوفت الأصلي (original)** أم عليه **سوفت تحويل سابق (converted / likely_converted)** أم **يحتاج فحص إضافي (needs_check)** إذا كتب المستخدم اسماً عاماً بدون HW/SW.
2. انتبه: إذا ذكر المستخدم اسمين مختلفين (أصل الجهاز vs الشاشة) أو ظهر تعارض بين HW Version / Customer ID والماركة الظاهرة، أو كان SW Version معروفاً في المنتديات كتحويل (مثل تحويلات 1506TV / 2507 / GX6605S / Ali3510)، فاحكم فوراً أنه محوّل واذكر الدليل في \`detectionEvidence\`.
3. **كيف تبحث صح بناءً على نتيجتك:**`;

      if (conversion?.preferredAction === 'revert_original') {
        conversionStrategyInstruction += `
- طلب المستخدم الآن **فك التحويل والرجوع للسوفت الأصلي**: ابحث عن ملفات الرجوع للأصلي / الدامب الأصلي (Dump) / طريقة التمرير بالUSB (` + '`rom.bin`' + `) أو لودر RS232، واجعل قسم \`firmware\` يعرض ملف/طريقة الرجوع للأصلي.`;
      } else if (conversion?.preferredAction === 'stay_converted') {
        conversionStrategyInstruction += `
- طلب المستخدم الآن **البقاء على التحويل الحالي وتحديثه بأمان**: ابحث عن أحدث سوفت وملف قنوات متوافق مع **السوفت المحوّل الحالي** بنفس Customer ID والهاردوير الحالي (وليس الأصلي) لمنع رسالة File Error.`;
      } else {
        conversionStrategyInstruction += `
- إذا اكتشفت أن الجهاز **محوّل (converted / likely_converted)**: ابحث افتراضياً في \`firmware\` و\`channelList\` عن الملفات المتوافقة مع **السوفت الحالي المثبت على الجهاز (التحويل الحالي بنفس Customer ID/HW)** حتى لا يظهر File Error أو يتوقف الريموت، مع وضع خطوات الرجوع للسوفت الأصلي كاملة في \`conversionAnalysis\`.
- إذا اكتشفت أن الجهاز **أصلي (original)**: ابحث عن أحدث سوفت وير رسمي وملف قنوات رسمي لهذا الموديل.
- إذا كان **needs_check** (الاسم عام ولم يظهر HW Version): ابحث عن الموديل الرسمي مع تنبيه واضح للمستخدم إذا كان هذا الموديل يشتهر بوجود تحويلات في السوق وكيف يتحقق من شاشة STB Info.`;
      }

      const focusInstruction =
        targetType === 'software'
          ? 'ركّز بشكل أساسي على أحدث ملف سوفت وير (Firmware / Software) أو ملف فك التحويل/الدامب مع الإبقاء على ملخص سريع لملف القنوات.'
          : targetType === 'channels'
            ? 'ركّز بشكل أساسي على أحدث ملف قنوات عربي/نايل سات حديث متوافق مع السوفت الفعلي المثبت على الجهاز (تذكّر أن ملف القنوات يتبع السوفت الحالي على الشاشة عند وجود تحويل!).'
            : 'ابحث عن كل من أحدث سوفت وير (Firmware) وأحدث ملف قنوات (Channel List - نايل سات / متعدد الأقمار) المتوافقين تماماً مع الحالة الفعلية للجهاز.';

      const effectiveSearchTerm =
        trimmedQuery ||
        [conversion?.originalModel, conversion?.convertedModel, specs?.model, specs?.hardwareVersion]
          .filter(Boolean)
          .join(' ');

      const searchPrompt = `ابحث في الإنترنت الآن (بما في ذلك المواقع العربية والعالمية المتخصصة في ملفات الريسيفرات والتحويلات مثل satdl و zinetsatdw و swdw و masrawysat و mohandsen و star7arab و مصراوي سات والمهندسين العرب والمواقع الرسمية) عن الجهاز التالي:
الاستعلام: ${effectiveSearchTerm}
${specsLines.length > 0 ? `بيانات الجهاز المستخرجة:\n${specsLines.join('\n')}` : ''}
${conversionLines.length > 0 ? `بيانات إضافية للمقارنة:\n${conversionLines.join('\n')}` : ''}

${conversionStrategyInstruction}
${focusInstruction}

ملاحظة هندسية مهمة حول الريسيفرات المحوّلة:
- عند وجود تحويل سابق، فإن الـ USB غالباً يرفض سوفت الشركة الأصلية برسالة (File Error / No Match File / Customer ID Error) لأن البوتلودر/Customer ID تغيّر ليتبع السوفت المحوّل.
- كذلك ملف القنوات يجب أن يكون متوافقاً مع قاعدة بيانات السوفت الحالي المثبت على الجهاز (التحويل الحالي) وليس الجهاز الأصلي قبل التحويل، وإلا قد يتوقف الجهاز على لمبة حمراء أو On.
- أيضاً الريموت كنترول وشاشة الأرقام الأمامية وشريحة الواي فاي (MT7601 / RT5370) قد تتأثر عند التحويل أو فك التحويل.

أرجع النتيجة باللغة العربية داخل كتلة JSON واحدة بصيغة \`\`\`json ... \`\`\` تحتوي على المفاتيح التالية بدقة (ولا تخترع روابط غير حقيقية؛ ضع فقط الروابط والمصادر التي وجدتها فعلياً في نتائج البحث):
{
  "receiverTitle": "الاسم الكامل المعتمد للجهاز (ويوضح إذا كان محوّلاً أم أصلياً)",
  "chipsetAndBoard": "المعالج ورقم البوردة أو نوع السيرفر المتوافق (مثل Sunplus 1506TV أو GX6605S أو Forever)",
  "compatibilityWarning": "تحذير فني مهم قبل التحديث (مثل مطابقة HW Version / Customer ID أو سحب Dump احتياطي)",
  "summary": "ملخص سريع من سطرين لحالة الدعم وأحدث ما توفر للجهاز على الإنترنت",
  "conversionAnalysis": {
    "status": "converted | likely_converted | original | needs_check",
    "isConverted": true,
    "confidence": "high | medium | low",
    "detectedOriginalModel": "اسم الجهاز الأصلي المتوقع أو المؤكد",
    "currentConvertedSoftware": "اسم السوفت الحالي المثبت على الجهاز (أو الأصلي إذا لم يكن محوّلاً)",
    "riskLevel": "high | medium | low",
    "detectionEvidence": "كيف حدد التطبيق تلقائياً أن الجهاز محوّل أم أصلي (مقارنة HW Version / SW Version / Customer ID / نتائج البحث)",
    "activeFirmwareTarget": "تم توجيه نتائج السوفت والقنوات بالأسفل لتتوافق مع: (السوفت المحوّل الحالي / السوفت الأصلي / ملف فك التحويل)",
    "explanation": "شرح فني واضح لحالة السوفت وهل يرفض الفلاشة أم لا",
    "stayOnConversionAdvice": "نصيحة دقيقة للتحديث الآمن على الوضع الحالي (بما في ذلك توافق ملف القنوات)",
    "revertToOriginalMethod": "usb_direct | usb_renamed | rs232_loader_dump | flash_programmer | unknown",
    "revertToOriginalSteps": [
      "خطوة 1 للرجوع للسوفت الأصلي (أو فك التحويل) بأمان — اتركها فارغة [] إذا كان الجهاز أصلياً غير محوّل",
      "خطوة 2 ..."
    ],
    "remoteAndWifiNotes": "تأثير التحديث أو فك التحويل على الريموت كنترول، البانل الأمامي، وشريحة الواي فاي (MT7601 / RT5370)",
    "loaderOrDumpSearchHints": "اسم اللودر أو صيغة الدامب/البوردة المطلوبة عند استخدام الكمبيوتر أو وصلة RS232"
  },
  "firmware": {
    "found": true,
    "latestVersion": "رقم أحدث إصدار سوفت وير تم العثور عليه (أو غير متوفر)",
    "releaseDate": "تاريخ الإصدار التقريبي أو الدقيق",
    "fileFormat": "صيغة الملف المتوقعة مثل .bin أو .abs أو .gz",
    "changelog": ["أهم ميزة أو إصلاح 1", "أهم ميزة 2"],
    "notes": "ملاحظات التحميل والتثبيت عبر USB أو اللودر (مع مراعاة حالة التحويل)",
    "sources": [
      { "title": "اسم الموقع أو الصفحة", "url": "https://...", "description": "وصف قصير للمحتوى في الصفحة" }
    ]
  },
  "channelList": {
    "found": true,
    "title": "عنوان أحدث ملف قنوات متوافق (مثال: ملف قنوات نايل سات عربي حديث)",
    "releaseDate": "تاريخ التحديث أو الشهر/السنة",
    "satellites": ["نايل سات", "أقمار أخرى إن وجدت"],
    "fileFormat": "صيغة ملف القنوات مثل .bin أو .sdx أو .chl",
    "notes": "طريقة اختيار الترتيب (عربي / إنجليزي / مسيحي / متحرك) والتأكد من توافقه مع السوفت الحالي",
    "sources": [
      { "title": "اسم الموقع أو الموضوع", "url": "https://...", "description": "وصف مختصر" }
    ]
  },
  "flashingSteps": [
    "الخطوة 1: سحب نسخة احتياطية (Dump) من السوفت والقنوات على فلاشة FAT32",
    "الخطوة 2: ...",
    "الخطوة 3: ..."
  ]
}`;

      const cacheKey = JSON.stringify({
        q: trimmedQuery.toLowerCase(),
        t: targetType,
        s: specs ?? null,
        c: conversion ?? null,
      });
      const cached = getCachedSearch(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const response = await generateWithRetryAndFallback(ai, (model, thinkingLevel) => ({
        model,
        contents: searchPrompt,
        config: {
          thinkingConfig: { thinkingLevel },
          tools: [{ googleSearch: {} }],
          systemInstruction:
            'أنت مساعد فني متخصص في أنظمة الستالايت والريسيفرات والتحويلات (Cross-flashing / Conversion / Dump / RS232 Loaders) في مصر والوطن العربي. اعتمد على بحث جوجل الحي لإيجاد أحدث الملفات والروابط الحقيقية ولا تختلق أرقام إصدارات أو روابط وهمية أبداً. التزم بإخراج JSON صالح داخل علامات ```json ```.',
        },
      }));

      const rawText = response.text ?? '';
      const structured = extractJsonBlock(rawText);

      // Extract verified Google Search Grounding URLs
      const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
      const rawChunks = groundingMetadata?.groundingChunks ?? [];
      const groundingSources: GroundingSource[] = [];
      const seenUrls = new Set<string>();

      for (const chunk of rawChunks) {
        const uri = chunk.web?.uri;
        const title = chunk.web?.title;
        if (uri && !seenUrls.has(uri)) {
          seenUrls.add(uri);
          groundingSources.push({
            title: title || uri,
            url: uri,
          });
        }
      }

      const webSearchQueries = groundingMetadata?.webSearchQueries ?? [];

      const responsePayload = {
        success: true,
        structured,
        rawText,
        groundingSources,
        webSearchQueries,
      };
      setCachedSearch(cacheKey, responsePayload);
      res.json(responsePayload);
    } catch (err) {
      console.error('Search updates error:', err);
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({
        error:
          classified.status === 500
            ? 'تعذّر إتمام البحث على الإنترنت حالياً. حاول مرة أخرى.'
            : classified.userMessage,
        details: classified.details,
      });
    }
  });

  // 3. Dedicated Processor Page: fetch latest firmwares & channel lists for a receiver processor family
  app.post('/api/processor-updates', async (req: Request, res: Response) => {
    try {
      const {
        processorId,
        processorName,
        chipsetCodes = [],
        popularBrands = [],
        forceRefresh = false,
      } = req.body as {
        processorId?: string;
        processorName?: string;
        chipsetCodes?: string[];
        popularBrands?: string[];
        forceRefresh?: boolean;
      };

      if (!processorId || !processorName) {
        res.status(400).json({ error: 'يرجى تحديد المعالج المطلوب.' });
        return;
      }

      const cacheKey = `proc:${processorId}`;
      if (!forceRefresh) {
        const cached = getCachedSearch(cacheKey);
        if (cached) {
          res.json(cached);
          return;
        }
      }

      const ai = getAiClient();

      const processorPrompt = `ابحث في الإنترنت الآن (بما في ذلك المواقع العربية والعالمية المتخصصة في ملفات الريسيفرات مثل satdl و zinetsatdw و swdw و masrawysat و mohandsen و star7arab ومصراوي سات والمهندسين العرب) عن **أحدث السوفتات وأحدث ملفات القنوات** المتوفرة حالياً لمعالج الريسيفر التالي:
المعالج: ${processorName}
أكواد الشرائح والبوردات: ${chipsetCodes.join(', ') || processorName}
أشهر الأجهزة العاملة بهذا المعالج: ${popularBrands.join('، ') || 'غير محدد'}

أرجع النتيجة باللغة العربية داخل كتلة JSON واحدة بصيغة \`\`\`json ... \`\`\` تحتوي على المفاتيح التالية بدقة (ضع فقط الروابط والمصادر الحقيقية التي ظهرت في نتائج البحث ولا تخترع روابط):
{
  "summary": "ملخص سريع من سطرين لحالة الدعم وأحدث ما توفر حالياً لأجهزة معالج ${processorName}",
  "firmwares": [
    {
      "title": "اسم الجهاز أو السوفت الأحدث لهذا المعالج",
      "version": "رقم الإصدار إن وجد",
      "releaseDate": "تاريخ الإصدار أو الشهر/السنة",
      "fileFormat": "صيغة الملف مثل .bin أو .abs أو .zip",
      "compatibilityNote": "ملاحظة التوافق (حجم الفلاشة / رقم البوردة / التحويل)",
      "sourceTitle": "اسم الموقع أو الصفحة",
      "url": "https://..."
    }
  ],
  "channelLists": [
    {
      "title": "عنوان أحدث ملف قنوات (مثال: ملف قنوات نايل سات عربي حديث لمعالجات ...)",
      "releaseDate": "تاريخ التحديث أو الشهر/السنة",
      "satellites": ["نايل سات"],
      "fileFormat": "صيغة الملف مثل .bin أو .sdx",
      "uploadMode": "وضع الرفع الآمن مثل UserDB فقط أو DB User أو عبر USB",
      "sourceTitle": "اسم الموقع أو الموضوع",
      "url": "https://..."
    }
  ],
  "safetyTips": [
    "نصيحة أمان 1 خاصة بتحديث هذا المعالج",
    "نصيحة أمان 2 خاصة بالتحويلات أو سحب Dump"
  ]
}`;

      const response = await generateWithRetryAndFallback(ai, (model, thinkingLevel) => ({
        model,
        contents: processorPrompt,
        config: {
          thinkingConfig: { thinkingLevel },
          tools: [{ googleSearch: {} }],
          systemInstruction:
            'أنت مهندس صيانة ريسيفرات خبير في معالجات الستالايت في مصر والوطن العربي. اعتمد على بحث جوجل الحي لإيجاد أحدث سوفتات وملفات قنوات حقيقية لكل عائلة معالج، ولا تختلق روابط أو إصدارات وهمية. التزم بإخراج JSON صالح داخل علامات ```json ```.',
        },
      }));

      const rawText = response.text ?? '';
      const structured = extractJsonBlock(rawText);

      const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
      const rawChunks = groundingMetadata?.groundingChunks ?? [];
      const groundingSources: GroundingSource[] = [];
      const seenUrls = new Set<string>();

      for (const chunk of rawChunks) {
        const uri = chunk.web?.uri;
        const title = chunk.web?.title;
        if (uri && !seenUrls.has(uri)) {
          seenUrls.add(uri);
          groundingSources.push({
            title: title || uri,
            url: uri,
          });
        }
      }

      const payload = {
        success: true,
        processorId,
        fetchedAt: new Date().toISOString(),
        structured,
        rawText,
        groundingSources,
      };
      setCachedSearch(cacheKey, payload);
      res.json(payload);
    } catch (err) {
      console.error('Processor updates error:', err);
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({
        error:
          classified.status === 500
            ? 'تعذّر جلب تحديثات المعالج حالياً. حاول مرة أخرى.'
            : classified.userMessage,
        details: classified.details,
      });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

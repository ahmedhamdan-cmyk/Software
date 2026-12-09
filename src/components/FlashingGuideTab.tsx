import React, { useState } from 'react';
import { CheckSquare, Square, ShieldAlert, Cpu, Info, ArrowLeftRight } from 'lucide-react';

const CHECKLIST_ITEMS = [
  {
    id: 'fat32',
    title: 'تهيئة الفلاشة بصيغة FAT32',
    desc: 'أغلب أجهزة الريسيفر لا تقرأ فلاشة NTFS عند التحديث؛ استخدم فلاشة بحجم 4–32 جيجا بصيغة FAT32.',
  },
  {
    id: 'dump',
    title: 'سحب نسخة احتياطية (Dump) قبل التحديث',
    desc: 'من قائمة التحديث بالUSB اختر Dump / نسخ احتياطي لحفظ السوفت وملف القنوات الأصلي لتفادي أي مشكلة.',
  },
  {
    id: 'conversion',
    title: 'التأكد هل الجهاز أصلي أم عليه تحويل سابق',
    desc: 'إذا كان اسم القائمة على التلفاز مختلفاً عن الموديل المكتوب على العلبة، فالجهاز محوّل ويجب عدم رفع سوفت الأصلي مباشرة قبل التحقق من Customer ID.',
  },
  {
    id: 'hw',
    title: 'مطابقة HW Version أو رقم البوردة',
    desc: 'لا ترفع سوفت لموديل مشابه فقط؛ تأكد من تطابق إصدار الهاردوير (مثل HSP06T0S1) لتجنب توقف الجهاز على اللمبة الحمراء.',
  },
  {
    id: 'power',
    title: 'عدم فصل الكهرباء أثناء الكتابة',
    desc: 'أثناء شريط التحميل (Writing Flash) اترك الجهاز حتى يعيد التشغيل تلقائياً.',
  },
];

const PROCESSOR_GUIDE = [
  {
    family: 'Sunplus (1506TV / 1506LV / 2507)',
    examples: 'سيناتور، كيوماكس، نوفا، تايجر الصيني، دراجون',
    infoScreen: 'Menu ← الضبط ← معلومات النسخة (أو كود 1506 / 6666)',
    channelFormat: '.bin / DB User',
  },
  {
    family: 'Guoxin (GX6605S)',
    examples: 'ستار لايف، ترومان ميني، بعض موديلات تايجر وسيناتور',
    infoScreen: 'Menu ← النظام ← حول STB / معلومات الجهاز',
    channelFormat: '.bin',
  },
  {
    family: 'Ali (3510 / 3516 / Forever)',
    examples: 'ستارسات 2000 إكستريم، تايجر T8، ميدياستار، جيون',
    infoScreen: 'Menu ← الضبط ← حول المستقبل (About STB)',
    channelFormat: '.sdx / .bin',
  },
  {
    family: 'Montage / Redline',
    examples: 'ريدلاين TS / Golden، أجهزة HD الاقتصادية',
    infoScreen: 'Menu ← الإعدادات ← حالة النظام (System Info)',
    channelFormat: '.bin / .udf',
  },
];

const CONVERSION_PROBLEMS = [
  {
    title: 'سبب ظهور رسالة File Error أو No Match File',
    desc: 'بعد التحويل يتغير كود العميل (Customer ID) داخل الفلاشة ليتبع السوفت المحوّل. عند محاولة رفع سوفت الجهاز الأصلي بالUSB، يرفضه الجهاز لأن الهوية مختلفة.',
  },
  {
    title: 'تحديث التحويل أم الرجوع للأصلي؟',
    desc: 'إذا أردت ملف قنوات فقط أو تحديثاً سريعاً، ابحث عن ملف يتبع «التحويل الحالي» على الشاشة. أما إذا أردت العودة للسوفت الأصلي، فابحث عن ملف «فك التحويل» أو الدامب الأصلي.',
  },
  {
    title: 'طرق فك التحويل الآمنة (Sunplus / GX)',
    desc: 'بعض الأجهزة تقبل التمرير عبر الفلاشة بعد إعادة تسمية الدامب إلى rom.bin ثم تشغيل الجهاز مع الضغط المتكرر على زر OK أو MENU، بينما تحتاج أخرى لوصلة RS232 ولودر على الكمبيوتر.',
  },
  {
    title: 'توقف الريموت أو الواي فاي بعد التحويل',
    desc: 'احتفظ دائماً بملف Dump قبل التجربة، وتأكد أن السوفت الجديد يدعم نفس ريموت الجهاز وشريحة الواي فاي (مثل MT7601 أو RT5370).',
  },
];

export const FlashingGuideTab: React.FC = () => {
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const toggle = (id: string) => {
    setChecked((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <ShieldAlert className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            قائمة فحص الأمان قبل تنزيل السوفت
          </h2>
        </div>

        <div className="space-y-3">
          {CHECKLIST_ITEMS.map((item) => {
            const isChecked = !!checked[item.id];
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggle(item.id)}
                className={`w-full text-right flex items-start gap-3 p-3.5 rounded-xl border transition-colors ${
                  isChecked
                    ? 'border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                {isChecked ? (
                  <CheckSquare className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Square className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    {item.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <ArrowLeftRight className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            التعامل مع الريسيفرات المحوّلة (تحويل سوفت سابق)
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {CONVERSION_PROBLEMS.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5"
            >
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {item.title}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <Cpu className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            دليل الوصول لشاشة معلومات النسخة وتصويرها
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {PROCESSOR_GUIDE.map((item) => (
            <div
              key={item.family}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2"
            >
              <div className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400" dir="ltr">
                {item.family}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                <strong className="text-slate-800 dark:text-slate-200">أجهزة شائعة:</strong>{' '}
                {item.examples}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                <strong className="text-slate-800 dark:text-slate-200">شاشة النسخة:</strong>{' '}
                {item.infoScreen}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                صيغة ملف القنوات:{' '}
                <span className="font-mono text-slate-800 dark:text-slate-200" dir="ltr">
                  {item.channelFormat}
                </span>
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            عند فتح شاشة معلومات النسخة على التلفاز، التقط صورة واضحة من تبويب «البحث والتصوير» وسيقرأ التطبيق المعالج وإصدار الهاردوير تلقائياً.
          </span>
        </div>
      </section>
    </div>
  );
};


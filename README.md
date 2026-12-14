# Rise of Power | سِفر الزمان

لعبة استراتيجية فردية باللغة العربية. الإصدار الحالي يضم ستة فصول قابلة للعب ومواجهة حرة. وثيقة تصميم الحملة الموسعة تضم ١٥ فصلًا من القرية الزراعية إلى العصر الحالي.

## التشغيل على ويندوز

فك ضغط المجلد بالكامل، ثم افتح index.html في Edge أو Chrome. اترك مجلدي src وassets بجوار ملف التشغيل. لا يحتاج اللعب إلى تثبيت حزم أو تشغيل خادم. للحفظ المحلي استخدم نفس المتصفح والمسار.

## التطوير

- index.html يحتوي عناصر الواجهة.
- src/game.js يحتوي قواعد المحاكاة والحملة والرسم والتحكم.
- src/game.css يحتوي تنسيقات الواجهة.
- docs/campaign.html هو المرجع لتطوير سيناريو الحياة عبر العصور.
- docs/original-design.html هو التصور الأول. صور الفصلين في docs معاينات سابقة.
- assets يحتوي رسوم اللعبة، واللعبة بتقراها منه مباشرة. استبدال ملف بنفس الاسم يغيّر الرسم في اللعبة. حافظ على المقاسات: الأيقونات ١٤٠×١٤٠، الشخصيات ١٨٤×١٥٣ PNG بخلفية شفافة، صور الحضارات ٢٨٥×٢٤٠. الاختبارات بتتأكد من وجود كل ملف ومقاسه.
- أسماء الملفات: icons/<العصر>-<النوع>.jpg و portraits/<العصر>-<الدور>.png. العصور: settlement وegypt وassyria وbabylon وgreece وrome. أنواع الأيقونات: resource وcraft وarchitecture وauthority. الأدوار: farmer وartisan وcourier وwarrior وleader.
- tests يحتوي اختبارات المحاكاة. شغّل الأمر التالي من المجلد الرئيسي باستخدام Node.js 22 أو أحدث.

```sh
node tests/run.cjs
```

## رفع المشروع إلى GitHub

أنشئ مستودعًا فارغًا باسم Rise-of-Power. من PowerShell داخل المجلد الذي يحتوي index.html نفّذ الأوامر التالية بعد التأكد من اسم المستودع في حساب ostako. تتطلب الأوامر Git وتسجيل الدخول لحساب لديه صلاحية الرفع.

```powershell
git init -b main
git add .
git commit -m "Import playable Rise of Power and campaign design"
git remote add origin https://github.com/ostako/Rise-of-Power.git
git push -u origin main
```

يمكن أيضًا رفع محتويات المجلد من واجهة GitHub. اجعل index.html وREADME.md في جذر المستودع.

إعداد مستخدم اللعبة وخطوات النشر في [دليل السيرفر](deploy/VPS.md). يبدأ اختبار المحاكاة تلقائيًا عند الدفع وفتح طلب دمج.

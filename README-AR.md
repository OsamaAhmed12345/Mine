# Logical Ad Discovery Paywall

هذه نسخة بسيطة لعمل اشتراك شهري 10 دولار مع تجربة مجانية 7 أيام باستخدام PayPal، ثم ربطه مع GPT Action.

## الفكرة

المستخدم يدخل صفحة الاشتراك، يكتب إيميله، ويربط PayPal من البداية. PayPal يعطيه تجربة مجانية 7 أيام ثم يجدد الاشتراك شهريًا تلقائيًا. بعد ذلك، الـ GPT يطلب نفس الإيميل ويتحقق من الاشتراك قبل تنفيذ الإعلان أو الكابشن.

## الحسابات المطلوبة

1. PayPal Business account.
2. Supabase account لحفظ المشتركين.
3. Render account للاستضافة.

## الخطوة 1: إنشاء جدول Supabase

1. افتح Supabase.
2. اعمل Project جديد.
3. افتح SQL Editor.
4. انسخ محتوى ملف `database.sql`.
5. اضغط Run.
6. من Settings ثم API، انسخ:
   - Project URL
   - service_role key

## الخطوة 2: إنشاء خطة اشتراك PayPal

اعمل Subscription Plan باسم:

`Logical Ad Discovery Monthly`

الإعدادات:

- السعر: 10 USD
- التكرار: Monthly
- التجربة المجانية: 7 days
- التجديد: Automatic
- الإلغاء: من حساب PayPal الخاص بالمستخدم

بعد إنشاء الخطة، انسخ `Plan ID`.

## الخطوة 3: رفع المشروع على GitHub

1. اعمل Repository جديد على GitHub.
2. ارفع كل ملفات هذا المجلد إليه.

## الخطوة 4: تشغيل المشروع على Render

1. افتح Render.
2. New ثم Web Service.
3. اربط GitHub repository.
4. Runtime: Node.
5. Start Command:

```bash
npm start
```

6. أضف Environment Variables من ملف `.env.example`.
7. غيّر `BASE_URL` إلى رابط Render النهائي.
8. اضغط Deploy.

ملاحظة تكلفة: Render يعرض Web Services تبدأ من Free، لكن للخدمة التجارية المستقرة قد تحتاج خطة مدفوعة. راجع السعر داخل Render قبل الإطلاق.

## الخطوة 5: PayPal Webhook

بعد ظهور رابط Render، افتح PayPal Developer Dashboard ثم أضف Webhook URL:

`https://YOUR-APP-URL.onrender.com/api/paypal/webhook`

اختر هذه الأحداث:

- BILLING.SUBSCRIPTION.ACTIVATED
- BILLING.SUBSCRIPTION.CANCELLED
- BILLING.SUBSCRIPTION.SUSPENDED
- BILLING.SUBSCRIPTION.EXPIRED
- BILLING.SUBSCRIPTION.PAYMENT.FAILED

انسخ Webhook ID وضعه في Environment Variables باسم:

`PAYPAL_WEBHOOK_ID`

## الخطوة 6: اختبار رابط الاشتراك

افتح:

`https://YOUR-APP-URL.onrender.com/subscribe`

جرب اشتراك بإيميلك. بعد النجاح، الموقع سيقول لك ارجع إلى GPT واستخدم نفس الإيميل.

## الخطوة 7: تركيب Action في GPT

1. افتح GPT Builder للـ GPT الخاص بك.
2. افتح Configure.
3. افتح Actions.
4. اضغط Create new action.
5. Authentication:
   - Type: API Key
   - Auth Type: Custom
   - Header name: `x-paywall-secret`
   - API Key: نفس قيمة `GPT_ACTION_SECRET`
6. في Schema، انسخ محتوى `openapi.yaml`.
7. غيّر:

`https://YOUR-APP-URL.onrender.com`

إلى رابط Render الحقيقي.

8. في Privacy Policy URL ضع:

`https://YOUR-APP-URL.onrender.com/privacy`

## الخطوة 8: تعليمات GPT

انسخ محتوى ملف `gpt-instructions-arabic.md` وضعه في أعلى Instructions داخل GPT Builder.

## سحب الأموال

الأموال تدخل إلى PayPal Business account. من PayPal:

1. افتح Wallet أو Balance.
2. اختر Transfer أو Withdraw.
3. اختر طريقة السحب المتاحة في مصر لحسابك.

طرق السحب تختلف حسب PayPal مصر وحسابك والبنوك/الكروت المرتبطة.

## ملاحظات مهمة

- لا تضع `PAYPAL_CLIENT_SECRET` أو `SUPABASE_SERVICE_ROLE_KEY` داخل GPT.
- هذه الأسرار توضع فقط في Render Environment Variables.
- هذه النسخة بداية بسيطة وليست بديلًا عن استشارة قانونية للـ Terms وPrivacy.

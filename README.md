# OH MY DOG — لوحة حسابات المتجر

لوحة حسابات ومخزون لمتجر مستلزمات الحيوانات الأليفة، بالعربية بالكامل.

- بيع سريع، مخزون، مصاريف، جرد أسبوعي، توزيع الدخل (Profit First)، حسابات الشركاء
- عملتان: ليرة سورية ودولار مع سعر صرف يومي
- صفحة واحدة `index.html` بدون أي بناء أو مكتبات

## الرابط
https://pet-store-dashboard-topaz.vercel.app/

## التشغيل
افتح `index.html` في المتصفح، أو انشره على أي استضافة ثابتة (Vercel, GitHub Pages).

## الاختبارات
```
cd tests && node suite.js
# على الموقع المنشور:
TEST_URL=https://pet-store-dashboard-topaz.vercel.app/ node suite.js
```
يحتاج Node و Playwright.

## قاعدة البيانات المشتركة (Supabase)

بدونها، كل هاتف يحفظ بياناته وحده. لتصبح البيانات مشتركة بين كل الشركاء:

1. في Supabase: **SQL Editor ← New query**، الصق محتوى `supabase/schema.sql` واضغط **Run**.
2. **Authentication ← Users ← Add user**: أنشئ حساباً (بريد + كلمة مرور) لكل شريك، وفعّل *Auto Confirm*.
3. أضف بريد كل شريك إلى جدول الفريق (SQL Editor):
   `insert into public.petshop_team (email) values ('...'), ('...');`
4. **Authentication ← Sign In / Providers**: أوقف *Allow new users to sign up*.
5. (اختياري) في Vercel: **Settings ← Environment Variables** أضف:
   - `SUPABASE_URL` = Project URL (من Supabase: Project Settings ← API)
   - `SUPABASE_ANON_KEY` = مفتاح anon / publishable
   ثم **Deployments ← Redeploy**.

بعدها يطلب الموقع تسجيل الدخول، وكل تغيير يظهر فوراً على كل الهواتف. أول مرة: من «المخزون» اضغط «إضافة الجرد مع الأسعار»، ثم أدخل سعر الصرف.

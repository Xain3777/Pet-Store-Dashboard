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

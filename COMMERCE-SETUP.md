Yangi loyiha uchun [README.md](README.md) dagi to‘liq o‘rnatish qadamlarini bajaring. Quyidagi bo‘limlar avvalgi versiyalar uchun.

## Stable order numbers and product deletion

Run `supabase/orzu-admin-refinements-upgrade.sql` after the earlier promotion migrations. It assigns existing orders permanent numbers in creation order and allocates new numbers from a database sequence. Numbers are display labels, not public lookup credentials; secure tracking tokens and ownership checks remain in place. Sequence numbers may have gaps after rolled-back transactions.

The admin delete action removes a product from the catalog and from promotion selections, retaining other selected products. Offers with no products left are removed. Historical order items remain unchanged. Deletion requires admin authorization and confirmation in the UI.

Statistics now default to all-time metrics without date controls. Revenue and sold quantities count completed orders only. Profile location detection fills the address and persists checkout coordinates; use Save Profile to save the profile address.

## Multiple products in a promotion

After the previous promotion upgrades, run `supabase/orzu-promotion-products-upgrade.sql` in Supabase SQL Editor. Existing offers keep their selected product. New offers can select up to 100 existing products, including upcoming products. Percentage/fixed discounts apply independently to each selected product; checkout uses the same database price function. Upcoming products remain unavailable for purchase.

Customers see product pictures and prices without promotion dates or countdowns. Admin cards show Gunaydin-style compact date/status badges. Login and registration return to `/`. The profile hover/click panel includes account links, notifications, logout, and location detection, which saves the address/coordinates to the customer's database checkout draft.

## Promotion pictures and detail modals

After the promotion-types upgrade, run `supabase/orzu-promotion-media-upgrade.sql` in Supabase SQL Editor. It adds promotion image and description fields without replacing existing offers. Images upload through the existing product-image storage bucket and admin-only storage policies. No Edge Function deployment is needed.

Promotion cards adapt the image, badge, description, and date layout from Azamat52/gunaydin-admin-work-panel-frontend. Product and promotion details adapt Azamat52/Orinboy-Hotdog inside dialogs. `/productdetail/:id` and `/promotiondetail/:id` can be shared or refreshed; closing a directly opened dialog returns to its list. Existing percentage/fixed discount checkout rules remain in effect; bundle, gift, birthday, and happy-hour mechanics from Gunaydin are not implemented here.

# Aksiya turlari, taymer va ko‘rinish yangilanishi

Oldingi migratsiyalar bajarilgan bo‘lsa, SQL Editor’da **supabase/orzu-promotion-types-upgrade.sql** ni to‘liq ishga tushiring, keyin saytni yangilang. Yangi Edge Function deploy qilish kerak emas.

- Admin kategoriyalar, mahsulotlar va aksiyalarda **ko‘z** tugmasi ko‘rsatish/yashirishni saqlaydi. Ochiq ko‘z — ko‘rinadi; chiziqli ko‘z — yashirilgan. Kategoriyani yashirish uning mahsulotlarini ham katalogdan yashiradi. O‘chirish shart emas.
- Mahsulot tahrirlashda **Sotuv holati → Sotuvda mavjud / Tez kunda**. Tez kunda mahsulotlari ko‘rinishi va aksiyaga qo‘shilishi mumkin, lekin admin sotuv holatini o‘zgartirmaguncha xarid qilinmaydi. Bu holat aksiya sanasidan alohida.
- Aksiya formasida mahsulotlar **Sotuvda mavjud / Tez kunda** guruhlarida ko‘rsatiladi. Mahsulotlar yangilanishidan keyin bir aksiyaga bir nechta mahsulot tanlash mumkin. Ommaga faqat ko‘rinadigan mahsulotlar chiqadi.
- **Foizli chegirma** — 1–90%; **Belgilangan summa chegirmasi** — so‘mda. Bir nechta aksiya ustma-ust kelsa, eng past narxli bittasi qo‘llanadi, chegirmalar qo‘shilmaydi. Yakuniy narx kamida 1 so‘m. Checkout buni bazada qayta hisoblaydi.
- Admin va sayt kartalaridagi taymer **kun–soat–daqiqa–soniya** formatida har soniya yangilanadi. Boshlanmagan aksiya **Tez kunda**, boshlangan aksiya **Tugashiga qoldi**, tugagan aksiya **Tugagan** ko‘rsatadi. Tugagan takliflar tarix sifatida ko‘rinadi, lekin chegirma ishlamaydi. Ularni ko‘z tugmasi bilan yashirish mumkin.
- Yangi aksiya turlari haqidagi bildirishnomada foiz yoki so‘m to‘g‘ri ko‘rsatiladi. Mavjud Realtime ulanishlari o‘zgarishlarni yangilaydi.

---

# Profil, bildirishnomalar va routing yangilanishi

Oldingi commerce sozlamalari tayyor bo‘lsa, SQL Editor ichida **supabase/orzu-notifications-upgrade.sql** faylini to‘liq ishga tushiring, keyin saytni yangilang. Bu yangi profil jadvallari, bildirishnoma tarixi, o‘qilgan belgilar va Realtime’ni yoqadi. **orzu-schema.sql** yoki oldingi migratsiyalarni qayta ishlatmang. Ushbu bosqichda yangi Edge Function deploy qilish yoki Google sozlamalarini o‘zgartirish shart emas.

- Admin kirish sahifasi har doim **/admin/login**. Himoyalangan sahifaga kirishdan oldin login so‘ralganda, kirishdan so‘ng o‘sha sahifaga qaytiladi.
- **/auth** standart holatda ro‘yxatdan o‘tish tabini ochadi. Hisobga kirilgan bo‘lsa **/account/profile** ga o‘tadi.
- Hisob bo‘limlari: **/account/profile**, **/account/orders**, **/account/notifications**. Buyurtmalar faol va yakunlangan/bekor qilingan guruhlarga ajratilgan. Filtrlar URL’da saqlanadi.
- Yangi faol mahsulot, yangi faol/rejalashtirilgan aksiya va shaxsiy buyurtma/to‘lov o‘zgarishlari bildirishnoma yaratadi. Xabarlar ushbu migratsiyadan keyingi hodisalardan boshlab yig‘iladi; eski hodisalar qayta yaratilmaydi. Mahsulot/aksiya xabarlari umumiy, buyurtma xabarlari faqat egasiga ko‘rinadi.
- Qizil badge o‘qilmaganlar sonini ko‘rsatadi. **O‘qilgan deb belgilash**, **Barchasini o‘qilgan qilish** yoki **Ko‘rish** belgini bazaga saqlaydi, shuning uchun sahifa yangilanganda va boshqa qurilmada ham saqlanadi.
- Admin panel tepasida **Ovozni yoqish** ni bosing. Tugma sozlamani saqlaydi va uch notali sinov signalini chaladi. Keyin **Ovozni sinash** bo‘lib qoladi. Yangi oynada brauzer ovozga ruxsat berishi uchun bir marta bosish talab etilishi mumkin. Oyna ochiq bo‘lishi va qurilma/tab ovozi o‘chirilmagan bo‘lishi kerak. Brauzer bildirishnomalariga ruxsat ovozdan alohida.

---

# Yangi funksiyalarni Supabase’da yoqish

Mavjud loyiha: **YOUR_PROJECT_REF**. Avvalgi login/parolingiz o‘zgarmaydi.

## 1. SQL

SQL Editor → New query ichida **supabase/orzu-commerce-upgrade.sql** faylini to‘liq ishga tushiring. Oldingi **orzu-features-upgrade.sql** allaqachon bajarilgan bo‘lishi kerak. Yangi migratsiya mavjud mahsulot/buyurtmalarni saqlaydi va takror ishlatilishi mumkin. **orzu-schema.sql** ni qayta ishlatmang.

Bu migratsiya aksiyalar, to‘lov holati, shaxsiy chek ombori, mijoz buyurtmalari, mehmon savatini hisobga o‘tkazish va Realtime jadvallarini sozlaydi. Cheklar **orzu-receipts** nomli private Storage bucket’da saqlanadi; bucket’ni public qilmang.

## 2. Email/parol va Google

- Authentication → Sign In / Providers: **Email**, **Google** va **Anonymous Sign-Ins** ni yoqing. Anonymous rejim hisob ochmasdan savatni bazada saqlash uchun kerak.
- Email tasdiqlash yoqilgan bo‘lsa, ro‘yxatdan o‘tgan xaridor emaildagi havolani ochadi. Haqiqiy email yetkazilishi uchun Auth SMTP sozlamalarini tekshiring.
- Google uchun Google Cloud’da Web application OAuth client yarating; Client ID va Client Secret’ni Supabase’dagi Google providerga kiriting. Secret frontend `.env` ga yozilmaydi.
- Google Cloud → Authorized redirect URIs:

  ```text
  https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
  ```

- Google Cloud → Authorized JavaScript origins: `http://localhost:5173` va haqiqiy saytingiz domeni. Google loyihasi test rejimida bo‘lsa, test email manzillarini ruxsat etilgan foydalanuvchilarga qo‘shing.
- Supabase → Authentication → URL Configuration: Site URL’ni haqiqiy saytingizga moslang. Redirect URLs ichiga `http://localhost:5173/auth` va haqiqiy saytingizdagi `/auth` manzilini kiriting.

Xaridor `/auth` sahifasida **Kirish / Ro‘yxatdan o‘tish** tablarini ko‘radi. Ikkala Google tugmasi ham bir xil hisobga olib kiradi; yangi Google foydalanuvchisi birinchi kirishda yaratiladi. Adminning `/admin` login/parol tizimi alohida qoladi.

Rasmiy yo‘riqnomalar: [Google provider](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [redirect URL sozlamalari](https://supabase.com/docs/guides/auth/redirect-urls).

## 3. Joy nomini aniqlash funksiyasi

Terminalda:

```bash
npx supabase functions deploy reverse-geocode --project-ref YOUR_PROJECT_REF --no-verify-jwt
```

Funksiya JWT’ni o‘zida Supabase Auth orqali tekshiradi; service-role kaliti faqat serverda ishlatiladi. Hosted Supabase standart server kalitlarini avtomatik beradi. Oldingi **admin-auth** funksiyasini qayta deploy qilish shart emas.

Tugma foydalanuvchi ruxsati bilan GPS koordinatalarini oladi, keyin server OpenStreetMap Nominatim’dan yaqin joy/manzil nomini so‘raydi. Natija bazadagi checkout/buyurtmaga saqlanadi. Admin panelda **Yaqin joy: nom** Google Maps koordinatalariga havola bo‘ladi. Aniqlangan joy nomi taxminiy; xaridor manzilini tekshirishi kerak. Xizmat ishlamasa koordinatalar saqlanadi va manzilni qo‘lda yozish mumkin.

So‘rovlar faqat tugma bosilganda yuboriladi. Server bir loyiha bo‘yicha taxminan 1 so‘rov/soniya limitini va 30 kunlik baza keshini ishlatadi. Koordinatalar nom topish uchun tashqi geokoderga yuboriladi. OSM atributsiyasi tugma ostida ko‘rsatiladi. Katta trafik uchun mos geokoderga o‘ting: `GEOCODE_URL` server sozlamasi Nominatim-mos reverse endpoint’ni almashtiradi. [Nominatim foydalanish qoidalari](https://operations.osmfoundation.org/policies/nominatim/).

## 4. Admin panel

- **Sozlamalar → Kartaga o‘tkazma**: do‘kon karta raqami va egasini yozing. Xaridor karta to‘lovini tanlaganda shu ma’lumot chiqadi.
- Xaridor JPG, PNG, WebP yoki PDF chek yuklaydi (10 MB gacha). Bu avtomatik bank ekvayringi emas: admin o‘tkazmani tekshirib tasdiqlaydi.
- Buyurtma o‘ng panelda ochiladi. Avval chekni **Tasdiqlash / Rad etish**, keyin holat tugmalari. Rad etilganda sabab yoziladi; xaridor Hisobim yoki Kuzatish oynasidan yangi chek yuboradi. Bekor qilish ham sabab talab qiladi va qoldiqni qaytaradi.
- **Aksiyalar**: mahsulot, foiz, boshlanish va tugash sanalarini kiriting. Sanalar qurilma vaqt mintaqasida kiritilib UTC’da saqlanadi. Boshlanish vaqti kiradi, tugash vaqti kirmaydi. Bir mahsulotda bir nechta aksiya bo‘lsa, eng katta faol chegirma ishlaydi. Checkout narxni bazada qayta hisoblaydi.
- **Database → Publications → supabase_realtime** ichida yangi migratsiyadagi jadvallar mavjudligini tekshiring. Odatdagi hosted loyihada migratsiya ularni avtomatik qo‘shadi. [Supabase Realtime](https://supabase.com/docs/guides/realtime/postgres-changes).

Mahsulotlar, sozlamalar, buyurtmalar, aksiyalar va savat o‘zgarishlari WebSocket orqali yangilanadi. Qayta ulanishda ma’lumotlar qayta olinadi; mavjud davriy tekshiruvlar zaxira sifatida qoladi. Ovoz/brauzer bildirishnomalari uchun admin oynasi ochiq bo‘lishi kerak.

## Ma’lumotlar saqlanishi

Savat, sevimlilar, checkout, buyurtmalar, chek fayllari va sozlamalar bazada/Storage’da. Brauzerda faqat tema va sessiya/ko‘chirish tokenlari saqlanadi. Hisobga kirishda shu brauzerdagi mehmon savati va buyurtmalari bir martalik token orqali hisobga o‘tadi (24 soat amal qiladi); token ishlatilgach o‘chiriladi. Tasdiqlashni boshqa brauzerda ochsangiz, mehmon tokeni o‘sha eski brauzerda qoladi — o‘sha brauzerda ham hisobga kiring. Hisobga kirishdan oldin yuklangan, hali yuborilmagan chekni qayta yuklash talab etilishi mumkin. Tasdiqlangan buyurtma cheklari saqlanadi.

## Tekshirish

Migratsiya va sozlamalardan so‘ng haqiqiy hisob bilan email/Google kirish, savatning boshqa qurilmada tiklanishi, karta cheki, rad etish/qayta yuklash, statuslar, aksiya tugash vaqti va ikki oynadagi jonli yangilanishni tekshiring. Lokal testlar hosted sozlamalar o‘rnini bosa olmaydi.

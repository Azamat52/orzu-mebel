Yangi loyiha uchun [README.md](README.md) dagi to‘liq o‘rnatish qadamlarini bajaring. Quyidagi bo‘limlar avvalgi versiyalar uchun.

# OrZu Mebel — sozlash

**Eng yangi yangilanish:** SQL Editor’da **supabase/orzu-promotion-types-upgrade.sql** ni bajaring (notifications migratsiyasidan keyin). So‘ng sahifani yangilang.

**Oldingi notifications yangilanishi:** SQL Editor’da **supabase/orzu-notifications-upgrade.sql** ni bajaring (commerce migratsiyasidan keyin). Admin tepasidagi **Ovozni yoqish** tugmasini bosing.

**Oldingi commerce yangilanishi:** [COMMERCE-SETUP.md](COMMERCE-SETUP.md) faylidagi tartibni bajaring: commerce SQL, Email/Google, reverse-geocode va do‘kon kartasi. Quyidagi bo‘lim oldingi yangilanishga tegishli.

Login hozir ishlayotgan bo‘lsa, uni qayta sozlamang.

1. Supabase **SQL Editor → New query** ichida **supabase/orzu-features-upgrade.sql** faylining to‘liq matnini ishga tushiring. Bu mavjud mahsulot va buyurtmalarni saqlaydi. Eski **orzu-schema.sql** faylini qayta ishlatmang.
2. **Authentication → Sign In / Providers → Anonymous Sign-Ins** ni yoqing. Bu xaridorning savati, sevimlilari va buyurtma tarixini bazada saqlash uchun kerak; xaridordan email so‘ralmaydi.
3. Saytni yangilang. Admin panelda kategoriyalar, ish vaqti va bildirishnoma sozlamalarini tekshiring. Ovoz uchun **Ovozni faollashtirish** tugmasini bosing.
4. Sinov mahsulotini savatga qo‘shib, sahifani yangilang. Keyin olib ketish/yetkazib berish buyurtmasi va holatlarini tekshiring.

Ushbu yangilanish uchun yangi funksiya deploy qilish shart emas. Quyidagi oldingi login sozlamalari faqat hali bajarilmagan bo‘lsa kerak.

## Oldingi dizayn va login sozlamalari

Avvalgi Supabase sozlamalari tayyor bo‘lsa:

1. SQL Editor ichida `supabase/orzu-design-upgrade.sql` faylini ishga tushiring. Oldingi `orzu-schema.sql` faylini qayta ishlatmang.
2. Authentication → Users ichidan mavjud administrator UUID sini oling. SQL Editor ichida bajaring:

   ```sql
   insert into public.orzu_admin_logins (user_id, username)
   values ('SIZNING_ADMIN_UUID', 'admin')
   on conflict (user_id) do update set username = excluded.username;
   ```

3. Terminalda yangi login funksiyasini joylang:

   ```bash
   npx supabase functions deploy admin-auth --project-ref YOUR_PROJECT_REF --no-verify-jwt
   ```

   CLI hisobdan chiqqan bo‘lsa, avval `npx supabase login` bajaring. `api` funksiyasi kerak emas.

4. `npm run dev` bilan saytni oching. `/admin` sahifasida login **admin**, parol esa oldingi Supabase foydalanuvchingizning paroli.
5. **Sozlamalar** ichida do‘kon ma’lumotlari, logotip, rang rejimi va hisob login/parolini boshqaring. Logotipni yuklagandan keyin **Logotipni saqlash** tugmasini bosing.

Yorug‘ / Qorong‘i / Tizim rejimlari butun saytga qo‘llanadi. Logotip ham do‘kon, kirish sahifasi va admin panelida bir xil bo‘ladi.

Yangi loyiha uchun to‘liq jadval, Storage va administrator yaratish tartibi README.md ichida.

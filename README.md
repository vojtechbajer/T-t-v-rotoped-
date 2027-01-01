# Rotoped

Jednoduchá webová aplikace na zápis jízd na rotopedu (doba, vzdálenost a kalorie z displeje) a hmotnosti.

- `/` zápis jízdy nebo hmotnosti a kalendář, kde den s jízdou zezelená
- `/grafy` souhrn, tři grafy jízd a graf hmotnosti za posledních 30 dní nebo 12 měsíců
- `/jizdy` karta Tabulka, kde se přepíná mezi jízdami a hmotností

Stránky jsou v `public/` v čistém HTML, CSS a JavaScriptu bez buildu. Data jsou v Supabase (`supabase/migrations`), web běží na Vercelu.

## Přístup

Aplikace nemá přihlašování. Databáze ke každému dotazu chce kód, který telefon dostane z odkazu `https://…/#kod=KOD` a zapamatuje si ho. V databázi je jen otisk kódu, do repozitáře kód nepatří. Nový kód se nastaví v Supabase:

```sql
delete from private.access_code;
insert into private.access_code values (encode(sha256('NOVY_KOD'), 'hex'));
```

`api/ping.js` spouští Vercel jednou denně, aby Supabase na bezplatném tarifu databázi po týdnu bez provozu neuspal.

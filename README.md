# Rez 🌲

**Rez** – אפליקציית מוזיקה ביתית: מחפשים שיר, לוחצים *הורד*, והוא נשמר אצלכם בטלפון –
עם שם, שנה, ז'אנר ועטיפה. בלי פרסומות, בלי מנוי, עובד גם בלי אינטרנט.

## התקנה באנדרואיד (פעם אחת, ~10 דקות)
1. מתקינים את **F-Droid** מ-https://f-droid.org ובתוכו את **Termux**.
2. ב-Termux מריצים:
   ```
   termux-setup-storage
   curl -L -o rez-install.sh https://github.com/ErezC12/rez/releases/latest/download/rez-install.sh && bash rez-install.sh
   ```
3. מורידים ומתקינים את האפליקציה: https://github.com/ErezC12/rez/releases/latest/download/Rez.apk
4. פותחים את **Rez** ומאשרים את ההרשאות. זהו!

עדכונים מגיעים לבד – Rez מודיע כשיש גרסה חדשה.

## Windows
מורידים את **Rez-Setup.cmd** ולוחצים עליו פעמיים – הוא מתקין הכל לבד (Python, yt-dlp, ffmpeg) ויוצר קיצור דרך על שולחן העבודה:
https://github.com/ErezC12/rez/releases/latest/download/Rez-Setup.cmd

או: מקש Windows+R, מדביקים ולוחצים Enter:
```
powershell -ExecutionPolicy Bypass -c "irm https://github.com/ErezC12/rez/releases/latest/download/rez-setup.ps1 | iex"
```
השירים נשמרים בתיקייה Music ← Rez, ו-Rez מתעדכן לבד.

---
Rez is a personal music app: search for a song, download it and keep it on your
phone with proper title, year, genre and cover art. Android (via Termux) and Windows.
Use it only for music you have the right to download.

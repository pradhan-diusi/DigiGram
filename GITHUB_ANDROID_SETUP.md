# DigiGram CRM — Android APK Build Guide (via GitHub Actions)

Aap bina apne computer par Android Studio install kiye seedha GitHub par Android `.apk` build kar sakte hain.

## Kaise Kaam Karta Hai
- App **Capacitor Android** se wrapped hai (`com.digigram.crm`).
- Web assets APK ke andar bundled hain (taki kam network mein bhi app turant khule) aur Cloud Sync calls (`GET/PUT /api/data`) direct live server **`https://dgpcrm.negis.workers.dev`** (Cloudflare D1) se sync hoti hain.
- Matlab **Website aur Android App dono par same Login, Roles, Users, Work Plans aur Projects** sync rahenge.

---

## Step-by-Step GitHub se APK Banane Ka Tarika

1. **GitHub par Naya Repository Banayein**
   - [github.com](https://github.com) par login karein aur **New Repository** (e.g., `DigiGram`) banayein.

2. **Project Code GitHub par Upload / Push Karein**
   - Aap **GitHub Desktop** se is folder (`c:\Users\pradeep.negi\Desktop\Projects\DigiGram`) ko publish kar sakte hain, ya **Git** install karke PowerShell mein run karein:
     ```powershell
     git init
     git branch -M main
     git add .
     git commit -m "DigiGram CRM with Android APK workflow"
     git remote add origin https://github.com/<YOUR_USERNAME>/DigiGram.git
     git push -u origin main
     ```

3. **APK Download Karein**
   - GitHub repository mein upar **Actions** tab par click karein.
   - **Build DigiGram Android APK** workflow automatically start ho jayega (ya aap **Run workflow** button se manually bhi chala sakte hain).
   - Build green (pass) hone ke baad workflow par click karein aur neeche **Artifacts** section se **`DigiGram-CRM-APK`** download karein.
   - Zip extract karke **`DigiGram-CRM.apk`** apne Android phone mein install karein.

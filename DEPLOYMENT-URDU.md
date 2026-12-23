# Jinnah Fees Management ko online kaise karein

Pehle sirf sample records ke saath **pilot** chalayein. **Production** woh alag app hai jisme real student aur fees ka data hoga. Neeche diye gaye commands Windows PowerShell ke liye hain. Har command ka result dekh kar agla step karein. Password, OTP, PIN, API key, recovery key ya student list chat mein na bhejein.

## 1. Pehle accounts aur data tayyar karein

- [Cloudflare dashboard](https://dash.cloudflare.com/) par institute ke control mein account banayein ya login karein. Email verify karein, MFA on karein aur recovery codes safe rakhein. Zero Trust ka free plan aur team name set karein.
- Admin aur Accountant ke liye do **alag** verified login emails chahiye. Login emails par MFA lagayein. Report receive karne ka address apne aap Admin login nahi banta.
- Windows app mein Admin → Settings → Backup & recovery → Download encrypted backup. Iski ek copy laptop se bahar aur matching recovery.key alag secure jagah rakhein. Local preview ko filhaal rehne dein.
- Agar local records sample hain to unhein online copy na karein. Agar real transactions bhi hain to pehle unki reconciliation aur migration ka faisla karein. Local SQLite aur D1 apas mein sync nahi hote.

## 2. Project ko Cloudflare se connect karein

VS Code mein Jinnah Fees Management folder kholein. Terminal → New Terminal mein PowerShell select karein. Is laptop par project dependencies pehle se installed hain. Fresh computer par Node 24 install karke pehle `npm.cmd ci` chalayein.

```powershell
node --version
npm.cmd test
npx.cmd wrangler login
npx.cmd wrangler whoami
```

Browser mein sahi account aur requested permissions check karke authorize karein. Agar account kisi aur institute ka ho to yahin ruk jaayein. [Wrangler login](https://developers.cloudflare.com/workers/wrangler/commands/general/)

## 3. Sirf test ke liye database banayein

[Cloudflare dashboard](https://dash.cloudflare.com/) mein D1 SQL Database kholein. Create database se **jinnah-fees-pilot** banayein. Database ID copy karke **wrangler.pilot.jsonc** mein sirf `REPLACE_WITH_PILOT_D1_ID` replace karein. Is waqt workers_dev aur preview_urls dono false rakhein. Pilot mein monthly email ka schedule band hai.

```powershell
npx.cmd wrangler d1 migrations apply jinnah-fees-pilot --remote --config wrangler.pilot.jsonc
npx.cmd wrangler d1 migrations list jinnah-fees-pilot --remote --config wrangler.pilot.jsonc
npx.cmd wrangler deploy --config wrangler.pilot.jsonc --dry-run
```

Prompt par account aur database ka naam dekhein. Sirf nayi pilot database mein 0001.sql apply karein. Pending migrations zero hon. Dry-run ka kaam bundle check karna hai. Agli command Worker ko account mein upload karegi. Is stage par public address band rahega. [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)

```powershell
npx.cmd wrangler deploy --config wrangler.pilot.jsonc
```

## 4. Login protection lagayein

1. Workers & Pages → jinnah-fees-pilot → Access → **Protect this Worker behind Access**.
2. **All traffic** select karein. Allow policy mein Include → Emails se sirf Admin aur Accountant ke exact addresses add karein. Everyone aur Bypass use na karein. Apply Access karein.
3. Zero Trust → Access → Applications mein isi application ka Audience (AUD) tag dekhein. Apni team ka domain bhi note karein. Sign-in ke liye configured identity provider use karein. Pilot ke liye email one-time PIN bhi configure kar sakte hain.
4. Worker → Settings → Variables and Secrets mein har entry ko **Secret** type mein save karein. Neeche wale names bilkul aise hi likhein. Real values source files mein na likhein.

| Secret | Value |
| --- | --- |
| ACCESS_ISSUER | https://TEAM.cloudflareaccess.com mein TEAM ko apne team name se badlein. Aakhir mein slash na lagayein |
| ACCESS_AUD | Isi Worker ki Access application ka audience tag |
| ADMIN_EMAIL | Admin ka approved login email |
| ACCOUNTANT_EMAIL | Accountant ka alag approved login email |
| ADMIN_PIN | Naya random 6-digit PIN |
| ACCOUNTANT_PIN | Alag random 6-digit PIN |
| PEPPER | Password manager se banaya hua random secret, kam az kam 32 characters. Iski protected copy rakhein |

Pilot ki keys aur PINs production mein dobara use na karein. Save aur Deploy ke baad Access ki All traffic policy dobara verify karein. Agar Access enable na ho to hostname band rakhein.

[Worker protection](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) · [Access identity](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) · [Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

## 5. Free test link on karein

Cloudflare account mein workers.dev subdomain set karein. **Sirf wrangler.pilot.jsonc** mein workers_dev ko true karein. preview_urls false aur crons khali hi rakhein. Phir pilot ko dobara deploy karein.

```powershell
npx.cmd wrangler deploy --config wrangler.pilot.jsonc
```

Dashboard ka exact HTTPS link kholein. Pehle private browser window mein bina login ke Access challenge aana chahiye. Agar app seedhi khul jaaye to workers_dev false karke pilot dobara deploy karein aur Access policy check karein. [workers.dev guidance](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)

### Sample test

- Ghair-manzur email ko access na mile. Admin aur Accountant ko alag browser profiles mein login karwa kar sahi role aur PIN check karein. Accountant ko admin history ya settings na dikhein.
- Student ka admission Rs. 20,000 rakhein. Accountant se Rs. 5,000 collect karein. Admin ko Rs. 15,000 baqaya aur collector Accountant dikhna chahiye. Admin se Rs. 4,000 correct karein. Ab baqaya Rs. 16,000 hona chahiye aur original collector Accountant hi rahe.
- Tuition installment, receipt print, cash aur bank, expense correction, daily closing, cancellation aur restore test karein. Do devices par same record update karke stale update rejection dekhein.
- Reports → Monthly PDF ko expected batch size aur Urdu names ke saath test karein. Worker logs aur CPU usage dekhein. Free tier par monthly PDF ka kaam fail ho sakta hai. Pilot mein scheduled mail off hai.
- Shared computer par app aur Access identity dono se sign out karein.

## 6. Real app alag banayein

1. Institute ka domain Cloudflare mein active hona chahiye. Khali hostname choose karein, misal ke taur par `fees.example.org`. Existing website ya email ke DNS records ko overwrite na karein. Production ke liye [custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) recommended hai.
2. Nayi empty D1 database **jinnah-fees** banayein. **wrangler.jsonc** mein REPLACE_WITH_D1_ID ko production database ID se replace karein. Pilot ID use na karein. workers_dev aur preview_urls dono false rakhein. Pehli deployment se pehle triggers mein crons ko temporary `[]` karein. Abhi route add na karein.
3. Account aur database dobara verify karke commands chalayein.

```powershell
npx.cmd wrangler whoami
npx.cmd wrangler d1 migrations apply jinnah-fees --remote --config wrangler.jsonc
npx.cmd wrangler d1 migrations list jinnah-fees --remote --config wrangler.jsonc
npm.cmd run check
npm.cmd run deploy
```

4. Step 4 ko **jinnah-fees** par repeat karein. Production ka apna Access AUD, login PINs aur PEPPER save karein. Production identity provider par MFA enforce karein. Pehle backup aur recovery setup complete karein.
5. Protection confirm hone ke baad wrangler.jsonc mein top-level routes property add karein. Neeche example hostname ko apne approved hostname se replace karein. JSON mein agle field se pehle comma lagayein.

```json
"routes": [{ "pattern": "fees.example.org", "custom_domain": true }]
```

6. Phir `npm.cmd run check` aur `npm.cmd run deploy` chalayein. Unapproved email aur dono authorized logins verify karein. Production mein dummy entries na karein. Cancellations bhi history mein rehti hain.

## 7. Backup aur recovery

- D1 Free mein [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) ki recovery window 7 din hai. Windows wale automatic batch backups cloud mein khud se transfer nahi honge. Cloud ka independent backup abhi full ledger ke liye hai.
- Private GitHub repo ki default branch mein reviewed code aur `.github/workflows/backup.yml` hona chahiye. Push se pehle exports, reports, .env, keys aur data files ko exclude karein. GitHub Actions enable karein.
- Backblaze B2 mein private bucket, retention aur jinnah/ prefix ki restricted write key banayein. GitHub → Settings → Secrets and variables → Actions mein CF_ACCOUNT, D1_ID, D1_READ_TOKEN, BACKUP_KEY, B2_REGION, B2_BUCKET, B2_KEY_ID aur B2_APP_KEY configure karein. D1 token ko zaroori read access tak rakhein. BACKUP_KEY alag 32 random bytes ka base64 ho. BACKUP_KEY aur production PEPPER ki copies alag safe rakhein.
- Actions → Encrypted accounts backup → Run workflow. B2 mein nayi encrypted file dekhein. Authorized read key se ek copy download karein. Secure computer par BACKUP_KEY ko privately environment mein set karke `node ops/backup.js restore archive.bak recovered.sqlite` naye output path par chalayein. Restore plaintext hota hai. Receipt numbers, balances aur journal verify karein. Live database par recovery test na karein.
- Workflow ka daily target 12:23 AM Pakistan time hai. Delay ho sakta hai. Failure notifications aur last successful copy monitor karein. GitHub aur B2 ke usage limits aur billing check karein. Alag cloud session files chahiye hon to unka setup alag karna hoga.

## 8. Monthly Brevo email

Production Worker mein BREVO_KEY, REPORT_FROM aur REPORT_TO ko Secret type mein save karein. Sender Brevo mein verified aur recipient institute ke liye authorized ho. Staff aur student details private hain. Windows ki saved key cloud mein khud nahi jati. Test ke liye sirf fictitious records ka PDF use karein.

Cloud email ka test karne ke liye pehle pilot ka monthly PDF manually download aur verify karein. Scheduled delivery test ke liye pilot mein sirf authorized test inbox aur sample ledger use karein. Pichle mahine ki entries na hon to pichle mahine ka PDF khali ho sakta hai. Test complete hote hi pilot ka schedule band aur test mail secrets remove karein.

Production cloud schedule se pehle Windows Task Scheduler mein **Jinnah Monthly Reports** agar enabled hai to disable karein. Dono senders ki alag history hai. Cloud report ki delivery aur CPU usage sample environment mein verify karne ke baad production wrangler.jsonc ke triggers mein crons ko `["0 4 1-3 * *"]` par wapas laayein aur deploy karein. Har mahine 1, 2 aur 3 tareekh ko 9 AM Pakistan time par pichla mahina check hoga. Pehle se logged send skip hoga. Activity log aur inbox dono check karein. PDF se database restore nahi hota.

[Workers CPU limits](https://developers.cloudflare.com/workers/platform/limits/) · [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [Brevo limits](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) · [Cron timing](https://developers.cloudflare.com/workers/configuration/cron-triggers/)

## 9. September intake aur pehla din

1. Ek cut-off date rakhein. Paper aur Excel se har batch ka student count, fees, received aur remaining balance verify karein.
2. Admissions → Existing student ya Import a batch. Import preview mein 100 first-year students tak ek baar mein check karein. Roll number unique, admission date original aur batch spelling consistent rakhein.
3. Agar Rs. 20,000 mein Rs. 5,000 pehle aa chuke hain to us fee ka opening credit Rs. 5,000 rakhein. Rs. 15,000 baqaya rahega. Unpaid ka credit zero rakhein. Ye pehle jama raqam aaj ke cash mein nahi aati.
4. Agar specific months ki payment history ya purani receipt chahiye to us amount ko opening mein include na karein. Collect fee mein original date, payment method aur month choose karein. Opening credit oldest installments par lagta hai. Imported purani payment ke liye software mein jis account se entry hoti hai wohi collector dikh sakta hai. Original collector aur paper receipt reference note mein likhein.
5. Student totals, course totals, fees, expense aur opening cash ko original register se milayein. Purane closed months ke PDF mein baad ki backdated entries khud shamil nahi hotin. Purane statements sambhal kar rakhein.
6. Cloud par pehla din finalize karne ke baad sirf ek ledger par entries karein. Network error aaye to dobara payment save karne se pehle receipt history check karein.


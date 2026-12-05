# Skill per lo sviluppo di VR Legio

Le skill non entrano nella build dell'app. Il collaudo del progetto usa
`vr-legio-collaudo`; le skill esterne restano locali e non vengono eseguite da CI.
Per replicare l'installazione in un altro checkout, usa l'installer Codex con
destinazione `.agents/skills` e queste fonti fissate. Leggi il contenuto prima
di usare gli script esterni. Non servono per aprire VR Legio offline.

| Repository | Revisione | Percorsi |
|---|---|---|
| angular/skills | 328f35b2343f7f5fd1fc5a623c976de2a1ca4e79 | angular-developer |
| microsoft/playwright-cli | bca79d3697a752a0b7fbfaeb09bcff18b9dab0a2 | skills/playwright-cli |
| vercel-labs/agent-skills | 5a37a6329fbad3666c3207392a6a7c0110e92efb | skills/web-design-guidelines |
| openai/skills | 49f948faa9258a0c61caceaf225e179651397431 | skills/.curated/security-best-practices, skills/.curated/security-threat-model, skills/.curated/gh-fix-ci, skills/.curated/gh-address-comments |

Documents, PDF e Spreadsheets possono essere riusate nell'ambiente Codex che le
include. Evita doppioni. `analizza-codice` è la skill personale per le revisioni
generali; `vr-legio-collaudo` è specifica di questo repository.

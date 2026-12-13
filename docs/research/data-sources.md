# Fonti dati per l'atlante interattivo del lavoro italiano (CP2021)

Ricerca condotta il 13/12/2026 solo su fonti primarie: siti ufficiali, API, file di dati e note metodologiche. Ogni affermazione marcata **[verificato]** viene da un endpoint che ho interrogato o da un file che ho scaricato e aperto. I campioni sono in `data/raw/research-samples/<fonte>/`. Le affermazioni marcate **[non verificato]** vengono da pagine descrittive o da risultati di ricerca che non ho potuto confermare con un download. I due casi sono tenuti separati.

Contesto: la CP2021 ha 5 livelli. Nel file ufficiale ho contato 9 grandi gruppi, 40 gruppi, 130 classi, 510 categorie e **813 unità professionali (UP)** [verificato, `istat-classificazioni/CP2021.xlsx`].

---

## 0. Sintesi per chi ha fretta

1. **La struttura CP2021 con nomi e descrizioni a tutti e 5 i livelli è libera e scaricabile.** Si trova in un file XLSX ISTAT e, con le "voci professionali" di 6° livello, nell'API JSON INAPP [verificato].
2. **Gli occupati per professione restano a livello di grande gruppo o poco più fini nei dati aggregati pubblici.**
   - IstatData/SDMX usa un codelist CP con 16 codici (1 digit con alcuni accorpamenti) [verificato].
   - Eurostat dà gli occupati per ISCO-08 a 2 digit [verificato].
   - Il microdato RCFL **MFR** ("file per la ricerca") contiene la CP2021 a **4 digit** (PROFM) e la **retribuzione lorda mensile** (INCGROSSM). Il pacchetto pubblicamente scaricabile però contiene solo metadati e un file d'esempio con dati casuali. Il file vero si ottiene su richiesta, per progetti di ricerca di università o enti di ricerca [verificato].
3. **I descrittori di "stile di vita" per UP esistono e sono aperti.** L'API INAPP (Indagine Campionaria sulle Professioni, modello O*NET) dà valori da 0 a 100 per ogni UP CP2021, sotto licenza IODL 2.0. Copre:
   - 57 item di contesto lavorativo: all'aperto, rumore, rischio, posture, ripetitività, autonomia, automazione, uso dell'e-mail e altri;
   - conoscenze, skill, attitudini, attività generalizzate, stili di lavoro, valori, RIASEC ed EQF.

   Tutto questo è [verificato].
4. **Non ho trovato retribuzioni per professione a dettaglio fine e in forma aperta.** Ecco cosa c'è:
   - ISTAT RACLI: retribuzioni orarie con media, mediana, 1° e 9° decile, ma per qualifica contrattuale (dirigente/impiegato, operaio, apprendista) × ATECO o provincia, **senza CP** [verificato].
   - Eurostat SES 2022: ISCO a 1 digit, solo imprese con almeno 10 addetti, sezioni B-S esclusa O [verificato].
   - L'unica fonte CP-fine è l'MFR RCFL (INCGROSSM, CP a 4 digit), con accesso su richiesta.
5. **L'esposizione all'AI è disponibile per ISCO-08 a 4 digit** (ILO WP140, 2025, CC BY 4.0, file su GitHub) [verificato]. Il join con la CP2021 passa però solo per **ISCO-08 a 3 digit**: è l'unico raccordo ufficiale ISTAT, e ogni UP CP2021 vi corrisponde in modo univoco [verificato].
6. **Domanda e difficoltà di reperimento (Excelsior)** sono classificate in CP2021 (le figure arrivano fino al 4° digit). Il sito però richiede un modulo con captcha e non ho trovato un download aperto o una licenza. Lo considero **non scriptabile** [verificato per il gate].

---

## 1. Schede per fonte

### 1.1 ISTAT – Classificazione CP2021 e raccordi

| Voce | Dettaglio |
|---|---|
| Pagina | https://www.istat.it/classificazione/classificazione-delle-professioni/ |
| Struttura CP2021 | https://www.istat.it/wp-content/uploads/2011/03/CP2021.xlsx (XLSX, 220 KB). Fogli `primo_digit`…`quinto_digit`, colonne `cod_n`, `nome_n`, `descr_n` [verificato] |
| Raccordo ISCO-08 ↔ CP2021 | https://www.istat.it/wp-content/uploads/2011/03/raccordo-ISCO08_III-Cp2021_V.xlsx. Colonne `codice Isco 08` (**3 digit**), `nome Isco 08`, `codice CP2021` (5 digit), `nome CP2021` [verificato] |
| Raccordo CP2011 ↔ CP2021 | https://www.istat.it/wp-content/uploads/2011/03/raccordoCp2011_III-Cp2021_V.xlsx. CP2011 **3 digit (classe)** → CP2021 5 digit [verificato] |
| Storici | `cp2011_I-Vdigit.xls` (CP2011, 800 UP) e `raccordo_Isco08_CP2011.xls` (anche questo ISCO a 3 digit), stessa cartella [verificato] |
| Navigatore | https://professioni.istat.it/sistemainformativoprofessioni/cp/ (il vecchio path `/cp2021/` dà 404). Le schede UP (`scheda.php?id=2.2.1.1.1&...`) contengono descrizione, "esempi di professioni" (voci) e "UP affini classificate altrove". HTML, nessuna API [verificato] |
| Licenza | Nessuna licenza esplicita sulla pagina. ISTAT dichiara in generale i contenuti sotto CC BY 3.0 IT [non verificato in questa sessione] |

**Cardinalità dei raccordi [verificato]:**
- *ISCO→CP2021*: 813 righe, 813 UP distinte, 122 codici ISCO-3 distinti. Ogni UP corrisponde a **un solo** gruppo ISCO a 3 digit, quindi la relazione è molti-a-uno.
- *Nessun raccordo ufficiale ISCO a 4 digit ↔ CP2021.* Per dati ISCO-4 (ILO, ESCO) bisogna aggregare a ISCO-3 oppure costruire un raccordo proprio.
- *CP2011→CP2021*: 813 righe, ogni UP CP2021 cade in una sola classe CP2011 (130 classi).
- *Differenze tra le edizioni*, con confronto sui codici UP: 743 codici comuni, 70 nuovi in CP2021, 57 scomparsi da CP2011. Un codice comune **non garantisce** lo stesso contenuto. Esempio: in CP2021 l'ICT diventa il gruppo 2.7, mentre in CP2011 i codici 2.1.1.5.x erano specialisti ICT.

### 1.2 ISTAT – IstatData / SDMX REST (esploradati)

| Voce | Dettaglio |
|---|---|
| Endpoint | `https://esploradati.istat.it/SDMXWS/rest/` (NSI Web Service v9.11). Lista dei dataflow: `/dataflow/IT1/all/latest` (14 MB, 5.081 dataflow) [verificato] |
| Occupati per professione | `150_938_DF_DCCV_OCCUPATIT1_14` "Occupati (migliaia) – Professione (dettaglio)" e `..._15` "Professione, cittadinanza". DSD `DCCV_OCCUPATIT1`, 14 dimensioni [verificato] |
| Granularità professione | Dimensione `OCCUPATION_2011`, codelist `CL_PROFESSIONE1`, **16 codici**: 10 "qualificate e tecniche" (101 dirigenti, 102 intellettuali, 103 tecniche), 20 (201 impiegati, 202 vendita/servizi), 30 (301 artigiani/operai/agricoltori, 302 conduttori), 40 non qualificate, 50 forze armate, 99 totale. È di fatto il **grande gruppo**, con il 2 e il 3 accorpati sotto il 10 e i gruppi 4–5 sotto il 20 [verificato] |
| Altre dimensioni con valori disponibili | `availableconstraint`: FREQ A/Q; REF_AREA IT, ITC, ITCD (Nord), ITD, ITE, ITFG (Mezzogiorno); SEX 1/2/9. Tutte le altre dimensioni (età, titolo, ATECO, posizione) sono fisse al totale [verificato] |
| Serie | Annuale 2004–2025, trimestrale 2004-Q1 – 2026-Q3 [verificato] |
| Altri flussi con la CP | `613_935_DF_DCCV_DIPL_OCCUP_REDD_2` (diplomati, "Professione CP2011"; il codelist `CL_CP2011` ha 694 codici fino a 4 digit, ma riguarda solo la popolazione dei diplomati dell'indagine sui percorsi). `612_939_DF_DCCV_LAU_OCCUP_RED_2` (laureati) e `392_636_..._5` (dottori di ricerca) sono simili. Popolazioni di nicchia, non utili per l'atlante [verificato per l'esistenza e il codelist] |
| Licenza | Il server non la riporta. Vale la policy ISTAT CC BY [non verificato] |

### 1.3 ISTAT – RACLI (retribuzioni dal registro, settore privato)

| Voce | Dettaglio |
|---|---|
| Dataflow | `533_957_DF_DCSC_RACLI_1…25`. "Retribuzioni orarie dei dipendenti del settore privato" per età, nascita, titolo, contratto, regime orario, classe di dipendenti, **qualifica contrattuale**, giorni retribuiti; varianti provinciali e ATECO a 2 digit [verificato] |
| Misure | `DATA_TYPE`: `HOUWAG_ENTEMP_AV_MI` (media), `_MED_MI` (mediana), `_FIRD_MI` (1° decile), `_NIND_MI` (9° decile) [verificato] |
| Professione | **Assente.** Esiste solo `CONTARCTUAL_OCCUPATION` (`CL_PROFILO_PROF`), con i valori 1 dirigente/impiegato, 6 operaio, 7 apprendista e 99 totale [verificato] |
| Anni | 2014–2023 [verificato]. Esempio 2023, totale ATECO: media 15,08 €/h, mediana 11,98, D1 8,66, D9 22,54 |
| Uso per l'atlante | Solo come contesto o benchmark. Non si collega alla CP |

### 1.4 ISTAT – Microdati RCFL

| Voce | Dettaglio |
|---|---|
| Pagina | https://www.istat.it/microdati/rilevazione-sulle-forze-di-lavoro-dati-trasversali-trimestrali/ (mIcro.STAT, dal I trim. 2014 al II trim. 2026) |
| Tipi di file (dalla Nota metodologica 2024 Q4 inclusa nel pacchetto) [verificato] | (1) **Sistan**: CP a 4 digit, provincia e comune. (2) **Standard**: CP a 3 digit, regione; *cessato con il IV trim. 2013*. (3) **MFR, file per la ricerca**: regione, provincia, grandi comuni, ATECO a 4 digit, **CP a 4 digit "con un'aggregazione del primo grande gruppo"**, età singola; dal 2009. (4) **mIcro.STAT ad uso pubblico**: scaricabile liberamente, "contenuto informativo minore" rispetto all'MFR. C'è anche il laboratorio ADELE |
| Pacchetti MFR scaricati | `https://www.istat.it/wp-content/uploads/2026/11/ISTAT_MFR_RCFL_2024-Quarto_trimestre_IT.zip` (2,9 MB) e `https://www.istat.it/wp-content/uploads/2026/05/ISTAT_MFR_RCFL_2024_IT.zip` (modulo ad hoc 2024). Trovati tramite la WP REST API: `https://www.istat.it/wp-json/wp/v2/media?search=RCFL` [verificato] |
| Contenuto dei pacchetti | Tracciato, questionario, nota metodologica, allegati (CP2021, ISCO08 a 4 digit, ATECO, errori campionari), più un file `..._ESEMPIO_STRUTTURA_FILE.txt` di 34 record, separatore `^`, *"dati generati casualmente e non utilizzabili per elaborazioni"* (dal `!Leggimi.html`). **Il microdato vero non è nel pacchetto** [verificato] |
| Variabili professione nell'MFR | `PROF1` (1 digit), `PROF3` (3 digit), `ISCO3D` (ISCO-08 a 3 digit), `PROFM` (**4 digit**; secondo DescrizioneFile è "limitazione al terzo digit per le posizioni di legislatori e dirigenti"). Esistono anche le versioni per il secondo lavoro e il lavoro precedente [verificato] |
| Variabili utili | `INCGROSSM`: retribuzione lorda media mensile MFR, "desunta dall'integrazione con i registri amministrativi, disponibile circa 18 mesi dopo"; solo dipendenti, nessun reddito da lavoro autonomo. `DIPAUT`/`POSPRO` (posizione), `QC20` (tempo determinato/indeterminato), `QC27` (part-time), `QC32` (ore abituali), `QC48–QC51` (lavoro serale, notturno, sabato, domenica), **`QC52` "ha lavorato da casa?" (smart working)**, `TISTUD`/`HATLEV`, `ETAM`, `CLETAQ`, `REG`, `PROVCM`, `COEF_CCP` (peso) [verificato] |
| Campione | Circa 70 mila famiglie per trimestre in circa 1.400 comuni (Nota metodologica) [verificato]. Con circa 510 categorie a 4 digit molte celle saranno piccole: serve la media annua e il controllo degli errori campionari (Allegato 5/6 `Errori_campionari_*.xls`) |
| File pubblico mIcro.STAT | **Non sono riuscito a individuare l'URL del file.** La pagina non ha link statici, la ricerca nella WP media API non lo trova e il download sembra avvenire via JS. Secondo la nota, il contenuto è ridotto rispetto all'MFR. **Il livello di digit della professione nel file pubblico non è verificato** |
| Accesso MFR | "per studiosi di università o enti di ricerca, a seguito della presentazione di un progetto di ricerca" [non verificato direttamente; da risultati di ricerca ISTAT] |

### 1.5 INAPP – Indagine Campionaria sulle Professioni (ICP) e API INAPP

| Voce | Dettaglio |
|---|---|
| API (homepage e documentazione) | https://api.inapp.org/ (200, HTML). "Tutti i dati prodotti dall'INAPP sono rilasciati sotto licenza **Italian Open Data License v2.0** … anche a scopi commerciali, a condizione che venga citata la fonte" [verificato] |
| Tecnologia | REST/GET con JSON (backend Elastic). Il `Content-Type` dichiarato è `text/plain` e il body inizia con spazi/BOM, quindi va fatto il trim prima del parse [verificato] |
| Classificazione | `https://api.inapp.org/professioni/search.php?idFamiglia=1&idIndice=1&flag=2`: indice Elastic `cp2021`, `total=8314`, **restituiti 8300** (9/40/130/510/813 + 6.798 voci di 6° livello). Mancano 14 voci, probabilmente per un cap: da verificare la paginazione. Campi `pkLivello`, `nome`, `descrizione`, `fkLivello` [verificato] |
| Altri endpoint classificazione | `flag=4&codice=<UP>` dà le voci professionali della UP. `flag=1&string=` ricerca testo. `flag=31&codice=` dà le professioni correlate. **`flag=33&codice=` dà il livello EQF** (es. 3.2.1.1.1 → EQF 6: conoscenza 6, abilità 4, competenza 5) [verificato] |
| Descrittori ICP | `https://api.inapp.org/professioni/survey.php?codice=<UP>&idDataset=<n>`. Dataset documentati e testati su 2.1.1.1.1 [verificato]: **1** compiti (importanza/frequenza 1–5); **2** conoscenze (importanza/complessità 0–100); **3**/16 skill; **4** attitudini; **5**/20 attività generalizzate; **6** condizioni di lavoro, dettaglio: 57 item H1–H57; **21** condizioni, sintesi: 3 macro-indici; **7**/18 valori; **8**/19 stili di lavoro (F1–F16); **10** professioni correlate; **11** posizionamento importanza-complessità; **13** fabbisogni (tipo 1 conoscenze, 2 skill); **22** RIASEC (Holland). Non documentati: 14 (link a un altro repertorio, anni 2014–2015), 15 e 17 (sintesi conoscenze/attitudini), 9 (link a portali di annunci), 23 |
| Item di contesto (ds 6), estratto | H15 al chiuso climatizzato; H17 all'aperto esposto; H22 rumore; H23 temperature estreme; H25 contaminanti; H29 malattie e infezioni; H30 altezze; H31 situazioni di rischio; H32 attrezzature pericolose; H34 seduto; H39 in piedi; H42 movimenti ripetitivi; H43 DPI; H45 gravità degli errori; H48 libertà di decisione senza supervisione; H49 livello di automazione; H51 compiti ripetitivi; H52 libertà su compiti e obiettivi; H53 competizione; H54 scadenze; H4 uso della posta elettronica; H8 interazione con il pubblico; H13/H14 persone aggressive o violente; H57 orario settimanale medio (classi) [verificato] |
| Scala | `importanza` da 0 a 100, con decimali (es. 90.47619). La trasformazione dalla scala Likert originale non è documentata nell'API [verificato il formato, non il metodo] |
| Versione CP | Le chiavi sono **CP2021**. Un codice solo-CP2021 (2.7.1.1.1, 5.4.1.1.1) restituisce dati, un codice solo-CP2011 (2.1.1.5.1) restituisce `[]` [verificato] |
| Anno ed edizione | L'API **non espone l'anno di riferimento**. La nota metodologica ICP (https://www.inapp.gov.it/wp-content/uploads/2023/01/ICP_nota-metodologica.pdf) descrive circa 16 mila lavoratori, circa 20 per UP, CAPI, UP **CP2011**. Esiste un bando INAPP 2022 per l'"ICP 3a edizione" (CAWI). **Non ho potuto stabilire** se i valori serviti vengano dall'edizione 2012–13 rimappata su CP2021 o dalla 3a edizione |
| Affidabilità | Circa 20 intervistati per UP, quindi stime con varianza alta. L'API non dà la numerosità per UP |
| Siti INAPP | www.inapp.gov.it, oa.inapp.gov.it, atlantelavoro e professioni restituiscono **403 Cloudflare** a curl, quindi non sono scriptabili. L'API su api.inapp.org invece risponde [verificato] |

### 1.6 INAPP – Atlante del lavoro e delle qualificazioni

- `https://atlantelavoro.inapp.org/` reindirizza a `https://www.inapp.gov.it/atlantelavoro`, che risponde **403 (challenge Cloudflare)** [verificato].
- Contenuto (ADA, aree di attività, collegate a CP e ATECO), formato e licenza: **non verificati**.
- Nella catalogazione api.inapp.org non ho trovato endpoint dedicati all'Atlante. Il dataset 14 dell'API restituisce codici `codiciOne` per UP, anni 2014–2015, di origine non documentata.

### 1.7 INPS – Osservatori statistici e open data

| Voce | Dettaglio |
|---|---|
| Osservatori | `https://servizi2.inps.it/servizi/osservatoristatistici/` è una SPA. Le route provate (`/api/getElencoOsservatori`, `/1`) restituiscono la shell HTML, nessun JSON trovato [verificato] |
| Open data CKAN | Documentato in https://www.inps.it/it/it/dati-e-bilanci/open-data/api-inps.html: `https://opendata.inps.it/opendata/api/3/action/package_list` (al momento **502 Proxy Error**) e `package_search` (funziona) [verificato] |
| Dataset rilevanti | Es. `lavoratori-dipendenti-per-qualifica-2015`, `lavoratori-dipendenti-per-sezione-ateco-e-qualifica-2015`, `lavoratori-dipendenti-retribuzione-2015`. Licenza `cc-by`, formati CSV/JSON/XLS/XML. **Anni di riferimento datati (2008–2015)** [verificato] |
| Professione | `package_search?q=professione` → **0 risultati**. Le classificazioni sono **qualifica** (operaio, impiegato, quadro, dirigente, apprendista) e **ATECO**, non CP [verificato] |
| Join CP2021 | Nessuno |

### 1.8 Unioncamere – Excelsior

| Voce | Dettaglio |
|---|---|
| Sito | https://excelsior.unioncamere.net/. Tutte le aree dati passano per `/raccolta-dati?destination=…`, un **modulo obbligatorio** (provincia, età, genere, ente, finalità, utilizzo) con **captcha**. Dashboard Tableau Public (`public.tableau.com/app/profile/unioncamere.anpal/viz/DashboardExcelsior/Home`) [verificato il gate] |
| Classificazione | Nota metodologica (https://excelsior.unioncamere.net/sites/default/files/documenti/Nota_Metodologica.pdf): le figure del "dizionario" Excelsior sono ricondotte alla **CP2021** sui 5 livelli. La PA e le aziende sanitarie pubbliche sono **escluse** dal campo. L'unità di rilevazione è l'impresa o l'unità locale provinciale; il panel è mensile [verificato] |
| Variabili per figura | Entrate previste, inquadramento, età, esperienza, **difficoltà di reperimento e motivi**, sostituzione e altro (Nota metodologica) [verificato]. Titolo di studio richiesto [non verificato] |
| Dettaglio CP | Il documento `Professioni_ISTAT.pdf` (55 pp.) elenca le figure per codice CP2021 **fino a 4 digit**, es. "1212.", "1221." [verificato] |
| Banca dati professioni | `/banca-dati-professioni/bdprof_nav.php?cod=…` naviga la CP2021 in HTML, ma la pagina UP non mostra dati [verificato] |
| Licenza e bulk | **Non trovati.** Non c'è un download aperto scriptabile |

### 1.9 INAIL – open data

| Voce | Dettaglio |
|---|---|
| Portale | https://dati.inail.it/portale/it.html (CKAN). Infortuni: `/portale/it/dataset/infortuni-sul-lavoro.html`, con release mensili e semestrali (quinquennio). Licenza IODL 2.0 [verificato il portale; i campi vengono dalla pagina del dataset] |
| Campi (mensile) | Data, provincia ISTAT dell'evento, sesso, età, luogo di nascita, modalità (in occasione di lavoro o in itinere), **ATECO del datore**, gestione, grande gruppo tariffario. **Nessuna variabile di professione** nei campi descritti [non verificato con il download del CSV] |
| Join CP2021 | Nessuno. Solo ATECO, quindi un'eventuale imputazione ATECO→CP con la matrice occupati RCFL resta grezza |

### 1.10 MEF / Dipartimento Finanze – statistiche dichiarazioni

| Voce | Dettaglio |
|---|---|
| Portale | https://www1.finanze.gov.it/finanze/analisi_stat/public/index.php?opendata=yes [verificato] |
| File | Es. `v_4_0_0/contenuti/REG_tipo_reddito_2025.csv` (CSV `;`, latin-1): classi di reddito × regione con frequenza e ammontare per tipo di reddito (lavoro dipendente, **lavoro autonomo**, imprenditore ecc.). Anche IRPEF comunale 2000–… (ZIP CSV) [verificato] |
| Professione | **Assente.** ISA e studi di settore sono per ATECO [non verificato il download ISA] |
| Uso | Contesto macro sul reddito da lavoro autonomo. Non si collega alla CP |

### 1.11 Eurostat

| Voce | Dettaglio |
|---|---|
| API | `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/<code>?geo=IT…` (JSON-stat 2.0) e SDMX 2.1 `/sdmx/2.1/dataflow/ESTAT/all` [verificato] |
| LFS occupati ISCO a 2 digit | `lfsa_egai2d`: dimensioni isco08 (55 codici, TOTAL/OC1/OC11…), age, sex, unit THS_PER; IT 2023–2025. Es. 2025: totale 24.053,3 mila; OC25 (ICT professionals) 190,5 [verificato] |
| LFS con altre breakdown | `lfsa_egais` (status × ISCO **1 digit** × età × sesso), `lfsa_egised` (× istruzione), `lfsa_etgais` (temporanei), `lfsa_epgais` (FT/PT), `lfsa_esgais` (autonomi), `lfsa_ewhuis` (ore abituali), `lfsa_eisn2` (× NACE). Sono tutti a 1 digit, tranne `egai2d` [verificato l'elenco; scaricati egai2d ed egais] |
| SES 2022 | `earn_ses22_14` (orarie per sesso, età, ISCO), `_21` mensili, `_28` annuali, `_47/_48/_49` (× NACE), `_18/_25/_32` (× classe di addetti). **ISCO a 1 digit** (TOTAL, OC1–OC9, OC0, aggregati OC1-5, OC6-8, OC7-9). Per l'IT i dati esistono solo con `sizeclas=GE10`. Es. media oraria 2022: totale 16,02 €; OC1 44,82; OC2 24,31; OC9 10,55. Indicatori `ERN`, `OPAY`, `OP_E_PC` [verificato] |
| SES quantili | `earn_ses22_mdeci`/`_adeci`: MED, P10, P90 (e S2) **solo per regime orario, non per occupazione**. IT 2022 mensile: mediana 2.149 €, P10 1.510, P90 3.948 [verificato] |
| Incompatibilità | SES: solo imprese con almeno 10 addetti, sezioni NACE B-S **esclusa O** (PA), niente autonomi, cadenza quadriennale (2018, 2022). LFS Eurostat: età 15–74, mentre ISTAT usa 15–89. Totale 2025: 24.053 (Eurostat 15–74) contro 24.117 (ISTAT 15–89) [verificato] |
| Licenza | Policy Eurostat di riuso libero con citazione [non verificato in sessione] |

### 1.12 ILO – Esposizione alla GenAI (WP140, 2025)

| Voce | Dettaglio |
|---|---|
| Pubblicazione | https://www.ilo.org/publications/generative-ai-and-jobs-refined-global-index-occupational-exposure (DOI 10.54394/HETP0387) |
| Dati | Repo https://github.com/pgmyrek/2025_GenAI_scores_ISCO08, collegato dalla pagina web WP140. File: `Final_Scores_ISCO08_Gmyrek_et_al_2025.xlsx` (una riga per task, 3.265 task, **427 occupazioni ISCO-08 a 4 digit**), `4digits_with_tasks.xlsx`, `DATA_DICTIONARY.md`. **LICENSE: CC BY 4.0** [verificato] |
| Variabili | `score_2025` per task (0–1), `mean_score_2025` e `SD_2025` per occupazione, `potential25` (Gradient 1–4, Minimal, Not Exposed), più i punteggi 2023 [verificato dal data dictionary] |
| Avvertenze | Misura il *potenziale tecnico*, non la perdita di posti. Le stime vengono da GPT-4o/Gemini sui task ISCO. Restano scoperti 9 codici (n.e.c. e forze armate) [verificato dal data dictionary] |
| Join CP2021 | ISCO-4 → **media a ISCO-3**, che si attribuisce a tutte le UP del gruppo ISCO-3 tramite il raccordo ISTAT. La media dovrebbe essere ponderata, ma ISTAT non pubblica pesi per ISCO-4. Le UP dello stesso ISCO-3 riceveranno tutte lo **stesso valore**. Confidenza media-bassa a livello di UP |
| Frey-Osborne | Basato su SOC (USA, 2013), con crosswalk SOC→ISCO→CP a perdita multipla. Lo sconsiglio come metrica principale. Non scaricato |

### 1.13 ESCO

| Voce | Dettaglio |
|---|---|
| API | `https://ec.europa.eu/esco/api/search?text=…&language=it&type=occupation`, `…/resource/occupation?uri=…&language=it`, `…/resource/concept?uri=http://data.europa.eu/esco/isco/C2144`. Le etichette sono in italiano [verificato] |
| Contenuto | Le occupazioni ESCO hanno un `code` che estende ISCO-4 (es. `2144.1.12`), skill essenziali e opzionali, `regulatedProfessionNote` (che rimanda al database UE delle professioni regolamentate) [verificato] |
| Bulk | https://esco.ec.europa.eu/en/use-esco/download (CSV, richiede modulo) [non verificato] |
| Join CP2021 | ESCO → ISCO-4 → ISCO-3 → UP, ancora molti-a-molti. Nessun raccordo ufficiale ESCO ↔ CP2021 [non verificato che non esista; non l'ho trovato] |

### 1.14 Cedefop – Skills forecast

- Metadati da data.europa.eu (`https://data.europa.eu/api/hub/search/search?q=cedefop%20skills%20forecast`): dataset `skills-forecast-2026`, XLS, **CC BY 4.0**, issued 2026-06-17, proiezioni fino al 2035 [verificato].
- Landing page: https://www.cedefop.europa.eu/en/datasets/dataset-skills-forecast. Il sito cedefop.europa.eu restituisce **403** a curl.
- Granularità occupazionale: ISCO a 2 digit [**non verificato**].
- Join CP2021: via ISCO, solo a livello aggregato.

### 1.15 Banca d'Italia – SHIW

- Le pagine di distribuzione dei microdati restituiscono 404 a curl con lo UA usato [verificato il fallimento].
- Secondo i risultati di ricerca, i microdati sono distribuiti in CSV/SAS/STATA "per uso di ricerca", con citazione obbligatoria. L'indagine è triennale dal 2025 [non verificato].
- Professione: dalle mie conoscenze SHIW codifica qualifica e settore, non la CP; **non verificato**. Priorità bassa.

### 1.16 Altre fonti considerate

- **Database UE professioni regolamentate**: https://ec.europa.eu/growth/tools-databases/regprof/home (SPA; per l'export non verificato). Utile per le abilitazioni italiane, con mappatura manuale verso le UP.
- **ATECO 2025**: https://www.istat.it/classificazione/ateco-2025/ e il navigatore. Serve solo come dimensione secondaria.
- **ISCO-08 a 4 digit**: elenco ufficiale (434 righe, `cod`, `nome`) nell'allegato RCFL `ISTAT_MFR_RCFL_Allegato_3_Allegato_Professioni_classificazione_ISCO08.xlsx` [verificato]. Il sito ILOSTAT restituisce 403 a curl.

---

## 2. Matrice di disponibilità

Legenda per il join: **D** = diretto CP2021; **I3** = via raccordo ISTAT ISCO-08 a 3 digit ↔ UP; **CP11** = via raccordo CP2011 a 3 digit; **—** = non collegabile.

| Famiglia di metriche | Fonte migliore | Granularità professione | Granularità geografica | Anno più recente | Join CP2021 | Confidenza |
|---|---|---|---|---|---|---|
| Gerarchia, nomi e descrizioni | ISTAT CP2021.xlsx + API INAPP (voci di 6° livello) | 5 digit (813 UP) + 6.798 voci | — | CP2021 (in vigore dal 2023) | D | Alta |
| Occupati (livelli) | Aperto: ISTAT SDMX `DCCV_OCCUPATIT1_14`. Fine: RCFL MFR `PROFM` | Aperto: grande gruppo (16 codici). Eurostat: ISCO a 2 digit. MFR: 4 digit | SDMX: IT + 5 ripartizioni. MFR: regione e provincia | 2025 (A), 2026-Q3 (Q). MFR 2024 | D (SDMX/MFR); I3 inverso per Eurostat a 2 digit (aggregabile, non disaggregabile) | Alta (aggregato); MFR media-alta per errori campionari |
| % sul totale | Derivata dai livelli sopra | come sopra | come sopra | come sopra | come sopra | Alta |
| Età | Eurostat `lfsa_egais` (ISCO 1 digit); MFR (4 digit) | 1 digit (aperto); 4 digit (MFR) | IT | 2025 / 2024 | I3 / D | Media |
| Sesso | ISTAT SDMX (grande gruppo); Eurostat a 2 digit; MFR | GG / ISCO-2 / 4 digit | IT + ripartizioni | 2025 | D / I3 | Alta |
| Geografia | ISTAT SDMX (ripartizioni); MFR (regione e provincia) | GG / 4 digit | Ripartizione / provincia | 2025 / 2024 | D | Media (celle piccole) |
| Titolo di studio | Eurostat `lfsa_egised` (1 digit); MFR `HATLEV`/`TISTUD` | 1 digit / 4 digit | IT | 2025 / 2024 | I3 / D | Media |
| Dipendente/autonomo | Eurostat `lfsa_egais`, `lfsa_esgais` (1 digit); MFR `DIPAUT` | 1 digit / 4 digit | IT | 2025 / 2024 | I3 / D | Media |
| Contratto (TD/TI, PT) | Eurostat `lfsa_etgais`, `lfsa_epgais` (1 digit); MFR `QC20`, `QC27` | 1 digit / 4 digit | IT | 2025 / 2024 | I3 / D | Media |
| Serie storiche | ISTAT SDMX 2004–2025 (GG); Eurostat a 2 digit | GG / ISCO-2 | IT + ripartizioni | 2025 | D / I3 | Alta (rottura di serie 2021 per il nuovo regolamento IESS) |
| Retribuzione media/mediana/percentili | MFR `INCGROSSM` (CP a 4 digit, dipendenti). Aperto: SES `earn_ses22_*` (ISCO 1 digit, ≥10 addetti). RACLI (qualifica, non CP) | 4 digit (MFR) / 1 digit (SES) | MFR regione / SES IT | MFR 2024 (con ~18 mesi di ritardo); SES 2022 | D (MFR) / I3 a 1 digit (SES) | Media (MFR) / Bassa per UP (SES) |
| Retribuzione oraria | SES `earn_ses22_14`; RACLI (qualifica × ATECO, D1/mediana/D9) | ISCO 1 digit / nessuna | IT; RACLI provincia | 2022 / 2023 | I3 a 1 digit / — | Bassa per UP |
| Reddito da lavoro autonomo | MEF statistiche dichiarazioni (per tipo di reddito × regione × classe) | **Nessuna** | Regione/comune | file 2025 | — | — (non disponibile per professione) |
| Descrittori di stile di vita (autonomia, all'aperto, fisico, rischio, ripetitività, automazione, contatto col pubblico, e-mail/PC) | **API INAPP ICP** ds 6/21 (+ 8 stili, 7 valori) | 5 digit (UP CP2021) | — | Anno non esposto (ICP; l'edizione resta da chiarire) | D | Media (circa 20 intervistati per UP) |
| Lavoro da remoto | MFR `QC52` (lavoro da casa, ultime 4 settimane) | 4 digit | regione | 2024 | D | Media. Assente in ICP |
| Turni, sera, notte, weekend | MFR `QC48–QC51` | 4 digit | regione | 2024 | D | Media |
| Requisiti d'ingresso / abilitazioni | API INAPP `flag=33` (EQF per UP); regprof UE; ESCO `regulatedProfessionNote` | 5 digit (EQF) | — | n.d. | D (EQF) / manuale (regprof) | Media (EQF); bassa (abilitazioni) |
| Skill e conoscenze | API INAPP ds 2/3/4/5 (+ 13 fabbisogni); ESCO (skill per occupazione) | 5 digit / ESCO→ISCO-4 | — | n.d. / ESCO corrente | D / I3 | Media-alta (INAPP) |
| Domanda di assunzioni e difficoltà di reperimento | Excelsior | CP2021 fino a 4 digit (figure) | Provincia | 2026 | D | Alta come contenuto; **accesso non scriptabile** |
| Esposizione all'automazione e alla GenAI | ILO WP140 (2025) | ISCO-08 a 4 digit | Globale (indice di task, non per paese) | 2025 | I3 (media ISCO-4 → ISCO-3 → UP) | Media-bassa a livello di UP |
| Previsioni | Cedefop Skills forecast 2026 | ISCO a 2 digit (non verificato) | IT | 2026 (orizzonte 2035) | I3 (aggregato) | Bassa per UP |
| Infortuni | INAIL open data | Nessuna (solo ATECO) | Provincia | mensile, corrente | — | — |

**Incompatibilità metodologiche da segnalare nell'interfaccia:**
- **Popolazioni diverse.** LFS ISTAT copre 15–89 anni, Eurostat 15–74. SES esclude imprese con meno di 10 addetti, PA (O) e autonomi. Excelsior esclude PA e sanità pubblica e misura *flussi di entrata previsti*, non stock. RACLI e INCGROSSM coprono solo i dipendenti (RACLI solo il settore privato).
- **ISCO ↔ CP.** L'unico ponte ufficiale è ISCO a **3 digit**. Ogni UP sta in un solo gruppo ISCO-3, ma un gruppo ISCO-3 contiene molte UP. I dati ISCO (Eurostat, ILO, ESCO, Cedefop) si possono quindi *attribuire per eredità* alle UP, non disaggregare: UP sorelle avranno valori identici.
- **Dati ISCO a 4 digit.** Per portarli su UP serve un raccordo non ufficiale, oppure l'aggregazione a 3 digit.
- **CP2011 ↔ CP2021.** Per le serie pre-2021 il raccordo ufficiale è da classe CP2011 a UP CP2021: si ricostruiscono solo serie a livello di classe.
- **Rottura di serie RCFL dal 2021** (regolamento IESS 2019/1700, ricostruzione con il Censimento permanente). Dal 2021 la retribuzione è **lorda** da registro; prima era netta dichiarata.
- **ICP.** Valori 0–100 normalizzati, con circa 20 rispondenti per UP. Il campione è estratto da imprese ed enti "attinenti" alla UP, non dalla popolazione degli occupati.

---

## 3. Cosa ho effettivamente scaricato e verificato

Tutti i file sono sotto `data/raw/research-samples/`.

| Fonte / endpoint | Esito | Contenuto campione |
|---|---|---|
| `esploradati.istat.it/SDMXWS/rest/dataflow/IT1/all/latest` | 200, 14 MB | 5.081 dataflow (`istat-sdmx/dataflows.xml`) |
| `…/dataflow/IT1/150_938_DF_DCCV_OCCUPATIT1_14/latest?references=all&detail=full` | 200 | DSD con 14 dimensioni; `CL_PROFESSIONE1` di 16 codici (10,101,102,1021,103,20,201,202,203,30,301,302,40,45,50,99) |
| `…/availableconstraint/150_938_DF_DCCV_OCCUPATIT1_14/all/all/all` | 200 | OCCUPATION_2011: 13 valori; REF_AREA: IT, ITC, ITCD, ITD, ITE, ITFG |
| `…/data/150_938_DF_DCCV_OCCUPATIT1_14/A.IT.9.Y15-89............?startPeriod=2022` (Accept: `application/vnd.sdmx.data+csv;version=1.0.0`) | 200 | 2025, migliaia: 101 dirigenti 784,9; 102 intellettuali 3.752,4; 103 tecniche 4.219,9; 201 impiegati 2.716,4; 202 vendita/servizi 4.583,5; 301 artigiani/operai 3.534,9; 302 conduttori 1.783,3; 40 non qualificati 2.498,4; 50 FFAA 243,4; 99 totale 24.117,2 |
| `…/data/150_938_…_14/..9.Y15-89.99.TOTAL.0010.0010.9.99.99.99.9.9` | 200 | Annuale 2004–2025; trimestrale 2004-Q1 – 2026-Q3 |
| `…/data/533_957_DF_DCSC_RACLI_24/A.IT.....WORLD.WORLD.9.9..TOTAL.TOTAL.0010.TOTAL` | 200 (con 13 chiavi → 422 "Not enough key values … expecting 15") | Orarie 2014–2023 per qualifica 1/6/7/99; 2023: media 15,08, mediana 11,98, D1 8,66, D9 22,54 |
| `…/codelist/IT1/CL_CP2011/latest?references=datastructure` | 200 | 694 codici; usato solo da `DCCV_DIPL_OCCUP_REDD` |
| `www.istat.it/wp-content/uploads/2011/03/CP2021.xlsx` e i 4 raccordi | 200 | Vedi §1.1. Prima UP: `1.1.1.1.1` "Membri di organismi di governo e di assemblee nazionali…" |
| `professioni.istat.it/sistemainformativoprofessioni/cp/scheda.php?id=2.2.1.1.1…` | 200 | "Ingegneri meccanici", voce "ingegnere meccanico", affine 3.1.3.1.0 |
| `www.istat.it/wp-json/wp/v2/media?search=RCFL` | 200 | Elenco degli ZIP `ISTAT_MFR_RCFL_*` 2022–2026 |
| `…/2026/11/ISTAT_MFR_RCFL_2024-Quarto_trimestre_IT.zip` | 200, 2,9 MB | Tracciato con `PROF1`, `PROF3`, `ISCO3D`, `PROFM`, `INCGROSSM`, `QC52`…; microdati **solo d'esempio** (34 record casuali) |
| Pagina mIcro.STAT RCFL | 200, ma nessun link al file | Download pubblico non individuato |
| `api.inapp.org/professioni/search.php?idFamiglia=1&idIndice=1&flag=2` | 200, 2,9 MB | 8.300 su 8.314 voci CP2021 (9/40/130/510/813/6.798) |
| `api.inapp.org/professioni/survey.php?codice=2.1.1.1.1&idDataset={1..8,10,16,18..22}` | 200 | ds6: 57 item (es. H4 e-mail 90,5; H17 all'aperto 6,0; H49 automazione 35,7; H52 autonomia 77,4); ds22 RIASEC; ds1 compiti con importanza/frequenza |
| `survey.php?codice=2.1.1.5.1&idDataset=6` (codice solo-CP2011) | 200, `[]` | Conferma che le chiavi sono CP2021 |
| `search.php?codice=3.2.1.1.1&flag=33` | 200 | EQF 6 |
| www.inapp.gov.it/*, oa.inapp.gov.it, atlantelavoro | **403 Cloudflare** | — |
| professionioccupazione.isfol.it | **522** | — |
| `ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/lfsa_egai2d?geo=IT&sex=T&age=Y15-74&sinceTimePeriod=2023` | 200 | 55 codici ISCO; 2025 totale 24.053,3 |
| `…/earn_ses22_14?geo=IT&sex=T&age=TOTAL` | 200 | Solo GE10; OC1 44,82 €/h … OC9 10,55 |
| `…/earn_ses22_mdeci?geo=IT` | 200 | Quantili solo per regime orario |
| `…/lfsa_egais?geo=IT&time=2025` | 200 | wstatus × ISCO 1 digit × età × sesso |
| `api.github.com/repos/pgmyrek/2025_GenAI_scores_ISCO08/contents/` + raw | 200 | `4digits_with_tasks.xlsx` (3.265 righe), LICENSE CC BY 4.0, data dictionary |
| `ec.europa.eu/esco/api/search…`, `/resource/occupation`, `/resource/concept` | 200 | "ingegnere meccanico minerario" 2144.1.12, 20 skill essenziali |
| `opendata.inps.it/opendata/api/3/action/package_search?q=…` | 200 (`package_list` → **502**) | Dataset per qualifica 2014–2015, cc-by; `q=professione` → 0 |
| `servizi2.inps.it/servizi/osservatoristatistici/…` | 200, solo shell SPA | Nessuna API individuata |
| `excelsior.unioncamere.net/raccolta-dati?...` | 200, modulo con captcha | Gate. Nota_Metodologica.pdf e Professioni_ISTAT.pdf scaricati |
| `dati.inail.it` | 200 (HTML) | CSV non scaricato |
| `www1.finanze.gov.it/…/REG_tipo_reddito_2025.csv` | 200 | Classi di reddito × regione × tipo di reddito |
| `data.europa.eu/api/hub/search/search?q=cedefop…` | 200 | `skills-forecast-2026`, XLS, CC BY 4.0. cedefop.europa.eu → **403** |
| bancaditalia.it, pagine SHIW | **404** a curl | — |
| ilostat.ilo.org | **403** | — |

---

## 4. Raccomandazioni per la vertical slice

### 4.1 Gerarchia CP2021 con nomi e descrizioni

```bash
# Ufficiale ISTAT (5 fogli, descrizioni complete)
curl -o CP2021.xlsx https://www.istat.it/wp-content/uploads/2011/03/CP2021.xlsx
# Raccordi
curl -o isco08_3d__cp2021_up.xlsx https://www.istat.it/wp-content/uploads/2011/03/raccordo-ISCO08_III-Cp2021_V.xlsx
curl -o cp2011_3d__cp2021_up.xlsx https://www.istat.it/wp-content/uploads/2011/03/raccordoCp2011_III-Cp2021_V.xlsx
# Voci professionali (6° livello) e alberatura in JSON (IODL 2.0); fare trim dei bytes iniziali prima del parse
curl -o cp2021_inapp.json "https://api.inapp.org/professioni/search.php?idFamiglia=1&idIndice=1&flag=2"
# Le 14 voci mancanti (8300 su 8314) si recuperano per UP:
#   https://api.inapp.org/professioni/search.php?idFamiglia=1&idIndice=1&flag=4&codice=<UP>
```

### 4.2 Occupati per professione (livello più fine disponibile apertamente)

```bash
H='Accept: application/vnd.sdmx.data+csv;version=1.0.0'
B=https://esploradati.istat.it/SDMXWS/rest/data/150_938_DF_DCCV_OCCUPATIT1_14
# Annuale e trimestrale, IT + ripartizioni, per sesso, tutte le voci professione (GG accorpati)
curl -H "$H" -o istat_occ_prof.csv "$B/..1+2+9.Y15-89.99.TOTAL.0010.0010.9.99.99..9.9?startPeriod=2004"
# Eurostat, ISCO-08 a 2 digit × sesso × età (poi CP-GG/ISCO-3 solo come aggregato)
curl -o eu_lfsa_egai2d_IT.json "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/lfsa_egai2d?geo=IT"
# Breakdown posizione/contratto/istruzione/PT/ore (ISCO a 1 digit)
for t in lfsa_egais lfsa_egised lfsa_etgais lfsa_epgais lfsa_esgais lfsa_ewhuis; do
  curl -o eu_${t}_IT.json "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/$t?geo=IT"; done
```

**Per arrivare a CP a 4 digit** (occupati, età, sesso, regione, titolo, posizione, contratto, smart working, turni e retribuzione lorda) serve richiedere a ISTAT l'**RCFL MFR**. Il tracciato e gli allegati si scaricano da `https://www.istat.it/wp-content/uploads/2026/11/ISTAT_MFR_RCFL_2024-Quarto_trimestre_IT.zip`. In alternativa c'è il laboratorio ADELE. Va deciso subito se il progetto ha un ente di ricerca che possa fare richiesta: è il collo di bottiglia principale.

### 4.3 Retribuzioni (migliore disponibile)

```bash
E=https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data
curl -o ses22_hourly_isco1.json  "$E/earn_ses22_14?geo=IT"   # media oraria × sesso × età × ISCO 1 digit (GE10)
curl -o ses22_monthly_isco1.json "$E/earn_ses22_21?geo=IT"
curl -o ses22_annual_isco1.json  "$E/earn_ses22_28?geo=IT"
curl -o ses22_monthly_quant.json "$E/earn_ses22_mdeci?geo=IT" # P10/MED/P90 (non per occupazione)
# Benchmark ISTAT RACLI (orarie media/mediana/D1/D9 per qualifica × ATECO 2 digit, 2014-2023)
curl -H "$H" -o racli_qualifica_ateco.csv "https://esploradati.istat.it/SDMXWS/rest/data/533_957_DF_DCSC_RACLI_24/A.IT.....WORLD.WORLD.9.9..TOTAL.TOTAL..TOTAL"
```

Le due query SDMX di §4.2 e §4.3 (occupati per GG × sesso × area dal 2004; RACLI per qualifica × tutte le ATECO) sono state eseguite il 13/12/2026: entrambe 200, rispettivamente 11.322 e 15.960 righe CSV. La variabile `$H` di §4.3 è quella definita in §4.2.

Nell'interfaccia va detto con chiarezza che il dato aperto arriva solo al **grande gruppo ISCO** e copre dipendenti di imprese con almeno 10 addetti, PA esclusa. Il dato per UP arriverebbe solo dall'MFR (`INCGROSSM`).

### 4.4 Descrittori di stile di vita, skill ed EQF per UP

```bash
# Per ognuna delle 813 UP (codici dal foglio quinto_digit di CP2021.xlsx); ritmo cortese, es. 1 req/s
for ds in 6 21 8 7 5 2 3 4 22 1; do
  curl -o "icp/${UP}_ds${ds}.json" "https://api.inapp.org/professioni/survey.php?codice=${UP}&idDataset=${ds}"
done
curl -o "icp/${UP}_eqf.json" "https://api.inapp.org/professioni/search.php?codice=${UP}&flag=33"
```

Mappatura suggerita degli indicatori (ds 6, valori 0–100):

| Indicatore | Item |
|---|---|
| Lavoro all'aperto | H17, H18 |
| Lavoro fisico | H35–H41 (opposto: H34 seduto) |
| Rischio | H31, H32, H30, H29, H23, H25 |
| Ripetitività | H42, H51 |
| Autonomia | H48, H52 |
| Automazione | H49 |
| Contatto con il pubblico | H8 |
| Conflitto e stress | H12, H13 |
| Lavoro da scrivania/digitale (proxy) | H4 e-mail, H34 seduto |

Il **lavoro da remoto non è presente in ICP**: si ricava solo dall'MFR (`QC52`).

### 4.5 Esposizione all'AI

```bash
curl -LO https://raw.githubusercontent.com/pgmyrek/2025_GenAI_scores_ISCO08/main/Final_Scores_ISCO08_Gmyrek_et_al_2025.xlsx
```

Procedura: si calcola `mean_score_2025` per ISCO-4, poi la media non ponderata per ISCO-3, poi si attribuisce a ogni UP tramite `raccordo-ISCO08_III-Cp2021_V.xlsx`. Nell'interfaccia va mostrata come "stima ereditata dal gruppo ISCO-08 a 3 digit".

### 4.6 Da non includere nella prima slice

- **Excelsior**: c'è il gate con captcha e la licenza non è chiara. Contattare Unioncamere per un accesso bulk.
- **INAIL, INPS, MEF**: non hanno la dimensione professione.
- **Cedefop**: granularità ISCO-2 non verificata e sito non raggiungibile via curl.
- **SHIW**: non accessibile e senza la CP.

### 4.7 Questioni aperte da chiudere

1. Anno ed edizione dei dati ICP serviti da api.inapp.org (2012–13 rimappata oppure 3a edizione). Va chiesto a INAPP. Va anche verificata la trasformazione in 0–100.
2. URL e contenuto del file RCFL **mIcro.STAT** ad uso pubblico (livello di digit della professione). La pagina usa download via JS: provare con un browser e ispezionare la richiesta.
3. Eleggibilità del progetto alla richiesta MFR, oppure accesso ADELE.
4. Licenza esplicita dei file di classificazione ISTAT (presunta CC BY).

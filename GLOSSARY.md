# Atlante del lavoro italiano

Strumento per esplorare l'universo delle professioni esercitate in Italia, come vivono le persone che le esercitano e quali sono accessibili a una persona specifica.

## Universo professionale

**Professione**:
Un nodo della classificazione ISTAT CP2021, a qualunque livello della gerarchia. È ciò che una persona *fa*, indipendentemente da dove lo fa.
_Avoid_: lavoro, mestiere, job, ruolo

**Livello**:
Uno dei cinque gradini della CP2021: grande gruppo (1 cifra), gruppo (2), classe (3), categoria (4), unità professionale (5).
_Avoid_: tier, depth

**Unità professionale**:
La foglia della CP2021 (codice a 5 cifre, es. `2.1.1.4.1`). È il livello più fine per cui esistono statistiche ufficiali.
_Avoid_: UP, occupazione

**Denominazione**:
Un titolo professionale concreto elencato da ISTAT sotto un'unità professionale (es. "pizzaiolo"). Non porta statistiche proprie.
_Avoid_: specializzazione, job title

**Settore**:
L'attività economica dell'unità produttiva in cui si lavora (classificazione ATECO). Dimensione distinta dalla professione.
_Avoid_: industria, comparto

**Posizione professionale**:
Il rapporto con cui si esercita il lavoro: dipendente, autonomo (indipendente), libero professionista, imprenditore, collaboratore.
_Avoid_: tipo di lavoratore, inquadramento

**Tipologia contrattuale**:
Per i dipendenti, la forma del contratto (tempo indeterminato/determinato, tempo pieno/parziale, ecc.).

**Occupati**:
Persone che nella settimana di riferimento hanno svolto almeno un'ora di lavoro retribuito, secondo la definizione della Rilevazione sulle forze di lavoro.
_Avoid_: lavoratori (quando si intende la grandezza statistica)

## Misure e qualità dei dati

**Metrica**:
Una grandezza osservabile associata a una professione (es. occupati, retribuzione oraria mediana), sempre accompagnata dalla sua provenienza.

**Provenienza**:
L'insieme di fonte, dataset, anno di riferimento, popolazione osservata, granularità, numerosità e trasformazioni da cui proviene un valore.
_Avoid_: source (da solo), metadata

**Stato del dato**:
La natura di un valore: *osservato*, *ereditato*, *aggregato*, *stimato*, *derivato*, oppure *non disponibile*.

**Ereditato**:
Valore pubblicato per un gruppo di un'altra classificazione (ISCO-08) e attribuito, tramite il raccordo ufficiale, a tutte le professioni che vi rientrano. Professioni sorelle hanno lo stesso valore.

**Snapshot**:
Copia datata e immutabile dei file di una fonte; è *chiuso* quando l'acquisizione è terminata. Un bundle costruito su snapshot non chiusi è *parziale*.

**Non disponibile**:
Assenza di un valore affidabile. Non equivale a zero e non penalizza una professione.
_Avoid_: null, zero, mancante (come sinonimo di zero)

**Descrittore**:
Una caratteristica qualitativa misurata su una professione da un'indagine (es. INAPP ICP), espressa su una scala ordinale propria (importanza, frequenza, livello).

**Indicatore derivato**:
Un valore costruito combinando descrittori o metriche secondo una metodologia pubblicata nell'atlante (es. indice di autonomia).

**Retribuzione**:
Compenso lordo da lavoro dipendente. Va sempre qualificata: effettiva, equivalente a tempo pieno, oraria, contrattuale (RAL).
_Avoid_: stipendio, salario, reddito (per i dipendenti)

**Reddito da lavoro autonomo**:
Reddito di autonomi e professionisti, da tenere separato dalla retribuzione; può essere imponibile, fatturato o utile, mai confusi tra loro.

## Profilo personale

**Profilo**:
L'insieme delle informazioni che una persona fornisce su di sé (situazione, vincoli, preferenze). Resta sul dispositivo della persona.
_Avoid_: account, utente

**Vincolo**:
Una condizione del profilo non negoziabile: una professione che lo viola è esclusa, salvo che il dato sia non disponibile, nel qual caso la violazione è "non verificabile".
_Avoid_: filtro (quando si intende il vincolo personale)

**Preferenza**:
Una condizione del profilo con un peso: contribuisce al punteggio di compatibilità ma non esclude.
_Avoid_: desiderio (usato come sinonimo)

**Compatibilità**:
Il risultato spiegabile del confronto tra profilo e professione: vincoli soddisfatti/violati/non verificabili, contributi delle preferenze, copertura dei dati.
_Avoid_: match score, affinità

**Affinità**:
Il punteggio 0–100 di una professione rispetto alle preferenze del profilo: media pesata di ranghi percentili, non una probabilità.
_Avoid_: probabilità, percentuale di match

**Scenario**:
Una variazione ipotetica del profilo (es. reddito minimo −20%) usata per osservare come cambia l'insieme delle professioni compatibili.
_Avoid_: what-if (nel testo dell'interfaccia va bene, nel modello no)

## TaskFlow - Task Manager (full stack)

Interfaccia moderna e pronta all'uso per un semplice task manager con frontend HTML/CSS/JS e backend Node/Express + SQLite.

### Funzionalità

- **Board Kanban**: colonne `Da fare`, `In corso`, `Completati` con drag & drop.
- **Filtri veloci**: tutti i task, oggi, prossimi giorni, completati.
- **Liste personalizzate**: crea/elimina liste (es. "Lavoro", "Personale") e filtra per lista.
- **Priorità e scadenza**: per ogni task puoi impostare livello di priorità e data di scadenza.
- **Modal di dettaglio**: doppio click su un task (o tasto modifica) per aprire il form completo.
- **Aggiunta veloce**: input rapido in alto (Invio per creare il task).
- **Pulizia completati**: bottone per rimuovere in blocco i task in `Completati`.
- **Tema scuro/chiaro**: toggle nella sidebar, memorizzato in `localStorage`.
- **Persistenza dati**: task e liste salvati in un database SQLite (`taskflow.db`) tramite API REST.

### Avvio backend + frontend

1. Installa le dipendenze (già fatto una volta):

   ```bash
   npm install
   ```

2. Avvia il backend (Express + SQLite) sulla porta 4000:

   ```bash
   node server.js
   ```

3. Apri `index.html` nel browser (doppio click) **oppure** servilo con un server statico (tipo `npx serve .`).  
   Il frontend parlerà con il backend su `http://localhost:4000/api`.

Il file `taskflow.db` verrà creato automaticamente nella root del progetto alla prima esecuzione del server.


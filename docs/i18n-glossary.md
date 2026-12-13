# i18n glossary

> Draft translation, review welcome. German (de) and Italian (it) were drafted without native
> review; corrections by native speakers are appreciated.

## Rules

- Data Domain product terms stay in English where Dell does: MTree, Cleaning, DDFS, ASUP,
  Retention Lock, Cloud Tier, Active Tier, DD OS, DDBoost, NVRAM, Service Tag, Spare, Alerts.
- Units are never hard-coded in text: use `{{unit}}` (symbols per language and system, see
  `unitSymbols`). Throughput stays `MB/s` in en/de/it.
- Neutral phrasing: no "Sie"/"du"/"tu"/"Lei" address.
- Keys, `{{placeholders}}` and plural suffixes (`_one`/`_other`) must be identical across languages
  (enforced by `src/i18n/index.test.ts`).
- Keep slide-title strings short: German runs about 1.5x the French length.

## Terms

| Concept            | fr                     | en                 | de                       | it                      |
| ------------------ | ---------------------- | ------------------ | ------------------------ | ----------------------- |
| MTree              | MTree                  | MTree              | MTree                    | MTree                   |
| Cleaning           | Nettoyage              | Cleaning           | Cleaning (Bereinigung)   | Ripulito / Ripulibile   |
| Replication        | Réplication            | Replication        | Replikation              | Replica                 |
| Compression factor | Facteur de compression | Compression factor | Kompressionsfaktor       | Fattore di compressione |
| Data reduction     | Réduction des données  | Data reduction     | Datenreduktion           | Riduzione dei dati      |
| Deduplication      | Déduplication          | Deduplication      | Deduplizierung           | Deduplica               |
| Retention Lock     | Retention lock         | Retention Lock     | Retention Lock           | Retention Lock          |
| Cloud Tier         | Cloud Tier             | Cloud Tier         | Cloud Tier               | Cloud Tier              |
| Active Tier        | Active Tier            | Active Tier        | Active Tier              | Active Tier             |
| Alerts             | Alertes                | Alerts             | Alerts                   | Alert                   |
| Enclosure / shelf  | Étagère                | Shelf              | Shelf                    | Enclosure               |
| Disk               | Disque                 | Disk               | Disk                     | Disco                   |
| Uptime             | Disponibilité          | Uptime             | Verfügbarkeit / Laufzeit | Uptime                  |
| Findings           | Constats               | Findings           | Befunde                  | Rilievi                 |
| Concerns           | Points d'attention     | Concerns           | Auffälligkeiten          | Punti di attenzione     |
| Annex              | Annexe                 | Annex              | Anhang                   | Appendice               |
| Severity           | Sévérité               | Severity           | Schweregrad              | Severità                |
| Certificate        | Certificat             | Certificate        | Zertifikat               | Certificato             |
| Link               | Lien                   | Link               | Link                     | Link                    |
| Fleet              | Parc                   | Fleet              | Systembestand            | Parco                   |
| Critical / Warning | Critique / Attention   | Critical / Warning | Kritisch / Warnung       | Critico / Attenzione    |
